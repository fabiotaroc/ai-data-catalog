import CryptoJS from 'crypto-js';

// Use a strong encryption key from environment variables
const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || 'your-very-secure-encryption-key-here';

if (!process.env.ENCRYPTION_KEY) {
  console.warn('Warning: Using default encryption key. Set ENCRYPTION_KEY environment variable for production.');
}

export function encryptPassword(password: string): string {
  try {
    const encrypted = CryptoJS.AES.encrypt(password, ENCRYPTION_KEY).toString();
    return encrypted;
  } catch (error) {
    console.error('Error encrypting password:', error);
    throw new Error('Failed to encrypt password');
  }
}

export function decryptPassword(encryptedPassword: string): string {
  try {
    const decrypted = CryptoJS.AES.decrypt(encryptedPassword, ENCRYPTION_KEY);
    const password = decrypted.toString(CryptoJS.enc.Utf8);
    
    if (!password) {
      throw new Error('Failed to decrypt password');
    }
    
    return password;
  } catch (error) {
    console.error('Error decrypting password:', error);
    throw new Error('Failed to decrypt password');
  }
}

export function validateDatabaseConnection(connection: {
  host: string;
  port: number;
  database: string;
  username: string;
  password: string;
  schema?: string;
  sslMode?: string;
}): { isValid: boolean; errors: string[] } {
  const errors: string[] = [];
  
  if (!connection.host || connection.host.trim() === '') {
    errors.push('Host is required');
  }
  
  if (!connection.port || connection.port < 1 || connection.port > 65535) {
    errors.push('Port must be between 1 and 65535');
  }
  
  if (!connection.database || connection.database.trim() === '') {
    errors.push('Database name is required');
  }
  
  if (!connection.username || connection.username.trim() === '') {
    errors.push('Username is required');
  }
  
  if (!connection.password || connection.password.trim() === '') {
    errors.push('Password is required');
  }
  
  return {
    isValid: errors.length === 0,
    errors
  };
} 