-- Tramites ULS - MySQL / MariaDB (XAMPP)
-- 1) Crear base: CREATE DATABASE IF NOT EXISTS tramites_uls CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
-- 2) USE tramites_uls;
-- 3) Ejecutar este archivo completo.

CREATE TABLE IF NOT EXISTS usuarios (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  email VARCHAR(255) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  rol ENUM('alumno', 'personal') NOT NULL,
  nombre VARCHAR(255) NOT NULL,
  creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_usuarios_email (email),
  KEY idx_usuarios_rol (rol)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
