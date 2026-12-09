<?php
// Helper: sessions + role checks.
declare(strict_types=1);

require_once __DIR__ . '/_db.php';

function start_session(): void
{
    if (session_status() !== PHP_SESSION_ACTIVE) {
        session_start(['cookie_httponly' => true, 'cookie_samesite' => 'Lax']);
    }
}

// The logged-in user, read fresh from the database (so a deleted user is logged out), or null.
function current_user(): ?array
{
    start_session();
    $id = (int) ($_SESSION['user_id'] ?? 0);
    if ($id <= 0) return null;
    $stmt = db()->prepare('SELECT id, username, role, customer_id FROM users WHERE id = ?');
    $stmt->execute([$id]);
    $user = $stmt->fetch();
    if (!$user) return null;
    $user['id'] = (int) $user['id'];
    $user['customer_id'] = $user['customer_id'] !== null ? (int) $user['customer_id'] : null;
    return $user;
}

// 401 if nobody is logged in.
function require_auth(): array
{
    $user = current_user();
    if (!$user) json_out(['error' => 'Authentication required.'], 401);
    return $user;
}

// 401 if not logged in, 403 if logged in with the wrong role.
function require_role(string ...$roles): array
{
    $user = require_auth();
    if (!in_array($user['role'], $roles, true)) {
        json_out(['error' => 'Forbidden: requires role ' . implode(' or ', $roles) . '.'], 403);
    }
    return $user;
}
