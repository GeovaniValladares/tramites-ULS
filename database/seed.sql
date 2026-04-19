-- Usuarios de prueba. Contraseña para ambos: demo123
USE tramites_uls;

INSERT INTO usuarios (email, password_hash, rol, nombre) VALUES
  (
    'alumno@uls.edu.sv',
    '$2b$10$mEtNoVz8fWuEkGlacQOkxeU3.yZxpDBRiyeMHlU6xmfODReRSgarS',
    'alumno',
    'Estudiante Demo'
  ),
  (
    'personal@uls.edu.sv',
    '$2b$10$mEtNoVz8fWuEkGlacQOkxeU3.yZxpDBRiyeMHlU6xmfODReRSgarS',
    'personal',
    'Personal Administrativo Demo'
  );
