<?php
// /api/auth.php   GET = who am I, POST = login, DELETE = logout
declare(strict_types=1);

require __DIR__ . '/_auth.php';
require __DIR__ . '/_rules.php';

$method = $_SERVER['REQUEST_METHOD'];

switch ($method) {
    case 'GET':
        json_out(['user' => require_auth()]);

    case 'POST':
        $data = json_in();
        $username = text_field($data['username'] ?? null, 'username', 60);
        $password = is_string($data['password'] ?? null) ? $data['password'] : '';
        if ($password === '') json_out(['error' => 'password is required.'], 422);

        $stmt = db()->prepare('SELECT id, username, password_hash, role, customer_id FROM users WHERE username = ?');
        $stmt->execute([$username]);
        $user = $stmt->fetch();
        if (!$user || !password_verify($password, $user['password_hash'])) {
            json_out(['error' => 'Invalid credentials.'], 401);
        }

        start_session();
        session_regenerate_id(true);
        $_SESSION['user_id'] = (int) $user['id'];

        json_out([
            'user' => [
                'id'          => (int) $user['id'],
                'username'    => $user['username'],
                'role'        => $user['role'],
                'customer_id' => $user['customer_id'] !== null ? (int) $user['customer_id'] : null,
            ],
        ]);

    case 'DELETE':
        start_session();
        $_SESSION = [];
        $p = session_get_cookie_params();
        setcookie(session_name(), '', time() - 3600, $p['path'], $p['domain'], $p['secure'], $p['httponly']);
        session_destroy();
        json_out(['message' => 'Logged out.']);

    default:
        json_out(['error' => 'Method not allowed.'], 405);
}
