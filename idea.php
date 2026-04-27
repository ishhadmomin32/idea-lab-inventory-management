<?php
session_start();

// Load env
$env = [];
if (file_exists('idea.env')) {
    foreach (file('idea.env', FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) as $line) {
        [$key, $value] = explode('=', $line, 2);
        $env[trim($key)] = trim($value);
    }
}

// DB Connection
try {
    $pdo = new PDO(
        "mysql:host={$env['DB_HOST']};dbname={$env['DB_NAME']};charset={$env['DB_CHARSET']}",
        $env['DB_USER'],
        $env['DB_PASS'],
        [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]
    );
} catch (PDOException $e) {
    die(json_encode(['error' => 'DB Connection failed: ' . $e->getMessage()]));
}

// JSON Response helper
header('Content-Type: application/json');

// Auth check
function requireLogin($role = null) {
    if (!isset($_SESSION['user_id'])) {
        http_response_code(401);
        echo json_encode(['error' => 'Login required']);
        exit;
    }
    if ($role && $_SESSION['role'] !== $role) {
        http_response_code(403);
        echo json_encode(['error' => 'Access denied']);
        exit;
    }
}

// Action handler
$action = $_POST['action'] ?? $_GET['action'] ?? '';

switch ($action) {
    case 'login':
        $username = $_POST['username'] ?? '';
        $password = $_POST['password'] ?? '';
        $stmt = $pdo->prepare('SELECT * FROM users WHERE username = ?');
        $stmt->execute([$username]);
        $user = $stmt->fetch();
        if ($user && password_verify($password, $user['password'])) {
            $_SESSION['user_id'] = $user['id'];
            $_SESSION['role'] = $user['role'];
            $_SESSION['username'] = $user['username'];
            echo json_encode(['success' => true, 'role' => $user['role']]);
        } else {
            http_response_code(401);
            echo json_encode(['error' => 'Invalid credentials']);
        }
        break;

    case 'register':
        requireLogin('admin'); // Only admin registers new users for now
        // Student self-register stub - extend later
        $data = json_decode($_POST['data'], true);
        $hash = password_hash($data['password'], PASSWORD_DEFAULT);
        $stmt = $pdo->prepare('INSERT INTO users (username, password, role, name, prn, phone, class, group_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
        $stmt->execute([$data['username'], $hash, $data['role'], $data['name'], $data['prn'], $data['phone'], $data['class'], $data['group_id']]);
        echo json_encode(['success' => true]);
        break;

    case 'equipment_list':
        $search = $_GET['search'] ?? '';
        $category = $_GET['category'] ?? '';
        $where = '1=1';
        $params = [];
        if ($search) {
            $where .= ' AND name LIKE ?';
            $params[] = "%$search%";
        }
        if ($category) {
            $where .= ' AND category = ?';
            $params[] = $category;
        }
        $stmt = $pdo->prepare("SELECT * FROM equipment WHERE $where");
        $stmt->execute($params);
        echo json_encode($stmt->fetchAll());
        break;

    case 'submit_request':
        requireLogin('student');
        $group_id = $_SESSION['group_id'] ?? null; // From user
        if (!$group_id) {
            echo json_encode(['error' => 'No group']);
            exit;
        }
        $equipment_list = json_decode($_POST['equipment_list'], true);
        $return_date = $_POST['return_date'];
        $stmt = $pdo->prepare('INSERT INTO requests (group_id, equipment_list, return_date) VALUES (?, ?, ?)');
        $stmt->execute([$group_id, json_encode($equipment_list), $return_date]);
        echo json_encode(['success' => true]);
        break;

    case 'requests_list':
        requireLogin();
        $role = $_SESSION['role'];
        if ($role === 'student') {
            // Own group's requests
            $stmt = $pdo->prepare('SELECT r.*, g.leader_name FROM requests r JOIN groups g ON r.group_id = g.id JOIN users u ON u.group_id = g.id WHERE u.id = ?');
            $stmt->execute([$_SESSION['user_id']]);
        } elseif ($role === 'mentor') {
            // Assigned groups' requests
            $stmt = $pdo->prepare('SELECT r.*, g.leader_name FROM requests r JOIN groups g ON r.group_id = g.id WHERE g.mentor_id = ?');
            $stmt->execute([$_SESSION['user_id']]);
        } else {
            // Admin: all
            $stmt = $pdo->query('SELECT r.*, g.leader_name FROM requests r JOIN groups g ON r.group_id = g.id');
        }
        echo json_encode($stmt->fetchAll());
        break;

    case 'mentor_review':
        requireLogin('mentor');
        $request_id = $_POST['request_id'];
        $status = $_POST['status'];
        $comment = $_POST['comment'] ?? '';
        $stmt = $pdo->prepare('UPDATE requests SET status = ?, mentor_comment = ? WHERE id = ?');
        $stmt->execute([$status, $comment, $request_id]);
        echo json_encode(['success' => true]);
        break;

    case 'admin_sanction':
        requireLogin('admin');
        $request_id = $_POST['request_id'];
        $status = $_POST['status'];
        $comment = $_POST['comment'] ?? '';
        if ($status === 'admin_sanctioned') {
            // Decrement qty
            $stmt = $pdo->prepare('SELECT equipment_list FROM requests WHERE id = ?');
            $stmt->execute([$request_id]);
            $list = json_decode($stmt->fetchColumn(), true);
            foreach ($list as $item) {
                $up = $pdo->prepare('UPDATE equipment SET available_qty = available_qty - ? WHERE id = ?');
                $up->execute([$item['qty'], $item['id']]);
            }
        }
        $stmt = $pdo->prepare('UPDATE requests SET status = ?, admin_comment = ? WHERE id = ?');
        $stmt->execute([$status, $comment, $request_id]);
        echo json_encode(['success' => true]);
        break;

    case 'manage_equipment':
        requireLogin('admin');
        if ($_POST['type'] === 'add') {
            $stmt = $pdo->prepare('INSERT INTO equipment (name, category, total_qty, available_qty) VALUES (?, ?, ?, ?)');
            $stmt->execute([$_POST['name'], $_POST['category'], $_POST['total_qty'], $_POST['available_qty']]);
        }
        echo json_encode(['success' => true]);
        break;

    case 'logout':
        session_destroy();
        echo json_encode(['success' => true]);
        break;

    default:
        http_response_code(400);
        echo json_encode(['error' => 'Invalid action']);
}
?>

