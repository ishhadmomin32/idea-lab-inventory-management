-- IdeaLab Inventory Database Schema
-- Run in phpMyAdmin: Create new DB 'idealab', then import this SQL.

DROP DATABASE IF EXISTS idealab;
CREATE DATABASE idealab;
USE idealab;

-- Users table
CREATE TABLE users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(50) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL, -- hashed
    role ENUM('student', 'mentor', 'admin') NOT NULL,
    group_id INT NULL,
    name VARCHAR(100),
    prn VARCHAR(20),
    phone VARCHAR(15),
    class VARCHAR(20),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Groups table
CREATE TABLE groups (
    id INT AUTO_INCREMENT PRIMARY KEY,
    leader_name VARCHAR(100) NOT NULL,
    prn VARCHAR(20) NOT NULL,
    phone VARCHAR(15) NOT NULL,
    class VARCHAR(20) NOT NULL,
    mentor_id INT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (mentor_id) REFERENCES users(id) ON DELETE SET NULL
);

-- Equipment table
CREATE TABLE equipment (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    category VARCHAR(50) NOT NULL,
    total_qty INT NOT NULL DEFAULT 0,
    available_qty INT NOT NULL DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Requests table
CREATE TABLE requests (
    id INT AUTO_INCREMENT PRIMARY KEY,
    group_id INT NOT NULL,
    equipment_list JSON NOT NULL, -- [{"id":1,"qty":2}, {"id":3,"qty":1}]
    return_date DATE NOT NULL,
    status ENUM('pending', 'mentor_approved', 'admin_sanctioned', 'rejected', 'returned') DEFAULT 'pending',
    mentor_comment TEXT,
    admin_comment TEXT,
    requested_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (group_id) REFERENCES groups(id) ON DELETE CASCADE
);

-- Sample Data

-- Test Users
INSERT INTO users (username, password, role, name, prn, phone, class) VALUES
('admin', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'admin', 'Admin User', NULL, '0000000000', NULL), -- password: password
('mentor1', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'mentor', 'Mentor One', NULL, '1111111111', NULL), -- password: password
('student1', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'student', 'Student Leader', 'PRN123', '9999999999', 'SE Comp A', 1); -- password: password

-- Sample Groups
INSERT INTO groups (id, leader_name, prn, phone, class, mentor_id) VALUES
(1, 'Student Leader', 'PRN123', '9999999999', 'SE Comp A', 2); -- mentor1

-- Sample Equipment
INSERT INTO equipment (name, category, total_qty, available_qty) VALUES
('Oscilloscope', 'Measurement', 5, 3),
('Multimeter', 'Measurement', 10, 8),
('Raspberry Pi 4', 'Computing', 4, 2),
('Soldering Iron', 'Tools', 15, 12);

-- Sample Request
INSERT INTO requests (group_id, equipment_list, return_date, status) VALUES
(1, '[{"id":1,"qty":1},{"id":3,"qty":1}]', '2024-12-01', 'pending');
