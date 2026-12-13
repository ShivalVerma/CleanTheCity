<?php
declare(strict_types=1);

/*
 * Clean The City front controller and JSON API.
 * The browser handles the game; this file issues short-lived game challenges,
 * checks score submissions, and reads/writes the MySQL leaderboard.
 */

session_start();

const MAX_GAME_SECONDS = 60;
const MAX_PLAUSIBLE_SCORE = 100000;

function send_json(int $status, array $data): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function get_database(): PDO
{
    $host = getenv('CLEAN_CITY_DB_HOST') ?: '127.0.0.1';
    $database = getenv('CLEAN_CITY_DB_NAME') ?: 'clean_the_city';
    $username = getenv('CLEAN_CITY_DB_USER') ?: 'root';
    $password = getenv('CLEAN_CITY_DB_PASSWORD') ?: '';
    $dsn = sprintf('mysql:host=%s;dbname=%s;charset=utf8mb4', $host, $database);

    return new PDO($dsn, $username, $password, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);
}

function valid_player_name($name): bool
{
    if (!is_string($name)) {
        return false;
    }

    $name = trim($name);
    return preg_match('/^[\p{L}\p{N} _-]{2,24}$/u', $name) === 1;
}

function handle_api_request(string $action): void
{
    if ($action === 'start') {
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
            send_json(405, ['success' => false, 'message' => 'Use POST to start a game.']);
        }

        $token = bin2hex(random_bytes(32));
        $_SESSION['game_challenge'] = [
            'token' => $token,
            'started_at' => time(),
            'used' => false,
        ];
        send_json(200, ['success' => true, 'token' => $token]);
    }

    if ($action === 'leaderboard') {
        if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
            send_json(405, ['success' => false, 'message' => 'Use GET to view the leaderboard.']);
        }

        try {
            $pdo = get_database();
            $query = $pdo->query(
                'SELECT player_name AS name, MAX(score) AS score
                 FROM leaderboard
                 GROUP BY player_name
                 ORDER BY score DESC, MIN(created_at) ASC
                 LIMIT 10'
            );
            send_json(200, ['success' => true, 'leaderboard' => $query->fetchAll()]);
        } catch (PDOException $error) {
            error_log('Clean The City leaderboard error: ' . $error->getMessage());
            send_json(503, [
                'success' => false,
                'message' => 'The leaderboard is unavailable. Check that MySQL is running and the database is set up.',
            ]);
        }
    }

    if ($action === 'submit') {
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
            send_json(405, ['success' => false, 'message' => 'Use POST to submit a score.']);
        }

        $rawBody = file_get_contents('php://input');
        $data = json_decode($rawBody === false ? '' : $rawBody, true);
        if (!is_array($data)) {
            send_json(400, ['success' => false, 'message' => 'The score submission was not valid JSON.']);
        }

        $name = isset($data['name']) && is_string($data['name']) ? trim($data['name']) : '';
        $score = filter_var($data['score'] ?? null, FILTER_VALIDATE_INT);
        $level = filter_var($data['level'] ?? null, FILTER_VALIDATE_INT);
        $correct = filter_var($data['correct'] ?? null, FILTER_VALIDATE_INT);
        $incorrect = filter_var($data['incorrect'] ?? null, FILTER_VALIDATE_INT);
        $token = isset($data['token']) && is_string($data['token']) ? $data['token'] : '';
        $challenge = $_SESSION['game_challenge'] ?? null;

        if (!valid_player_name($name)) {
            send_json(422, ['success' => false, 'message' => 'Enter a name with 2–24 letters, numbers, spaces, _ or -.']);
        }
        if ($score === false || $level === false || $correct === false || $incorrect === false
            || $score < 0 || $score > MAX_PLAUSIBLE_SCORE || $level < 1 || $level > 100
            || $correct < 0 || $incorrect < 0 || $correct > 10000 || $incorrect > 10000) {
            send_json(422, ['success' => false, 'message' => 'The submitted score or game statistics are out of range.']);
        }
        if (!is_array($challenge) || !isset($challenge['token'], $challenge['started_at'], $challenge['used'])
            || !hash_equals((string) $challenge['token'], $token) || $challenge['used'] === true) {
            send_json(403, ['success' => false, 'message' => 'This game session is not valid. Start a new game and try again.']);
        }

        $elapsed = time() - (int) $challenge['started_at'];
        if ($elapsed < 5 || $elapsed > MAX_GAME_SECONDS + 30) {
            send_json(422, ['success' => false, 'message' => 'This game session has expired or ended too quickly.']);
        }

        $completedLevels = $level - 1;
        $maximumCorrect = (int) floor($elapsed / 0.5);
        $maximumPossibleScore = ($maximumCorrect * 10) + ($incorrect * 0);
        $minimumCorrectForLevel = 3 * (int) (($completedLevels * ($completedLevels + 5)) / 2);
        $maximumCorrectForLevel = $minimumCorrectForLevel + (3 * (2 + $level));
        if ($correct > $maximumCorrect || $score > $maximumPossibleScore
            || $score > ($correct * 10)
            || $correct < $minimumCorrectForLevel || $correct > $maximumCorrectForLevel) {
            send_json(422, ['success' => false, 'message' => 'The score does not match the game activity. Please play a new round.']);
        }

        $_SESSION['game_challenge']['used'] = true;
        try {
            $pdo = get_database();
            $statement = $pdo->prepare(
                'INSERT INTO leaderboard (player_name, score, levels_completed, correct_count, incorrect_count)
                 VALUES (:name, :score, :levels, :correct, :incorrect)'
            );
            $statement->execute([
                ':name' => $name,
                ':score' => $score,
                ':levels' => $completedLevels,
                ':correct' => $correct,
                ':incorrect' => $incorrect,
            ]);
            send_json(200, ['success' => true, 'message' => 'Your score was saved.']);
        } catch (PDOException $error) {
            error_log('Clean The City score submission error: ' . $error->getMessage());
            send_json(503, [
                'success' => false,
                'message' => 'Your score could not be saved. Check that MySQL and the leaderboard table are available.',
            ]);
        }
    }

    send_json(404, ['success' => false, 'message' => 'That API action was not found.']);
}

$action = isset($_GET['action']) && is_string($_GET['action']) ? $_GET['action'] : '';
if ($action !== '') {
    handle_api_request($action);
}

// XAMPP may choose index.php before index.html as the directory welcome page.
// Serving the existing HTML here keeps the requested project URL working.
$pagePath = __DIR__ . DIRECTORY_SEPARATOR . 'index.html';
if (!is_file($pagePath)) {
    http_response_code(500);
    header('Content-Type: text/plain; charset=utf-8');
    echo 'The game page is missing. Restore index.html to the project folder.';
    exit;
}
header('Content-Type: text/html; charset=utf-8');
readfile($pagePath);
