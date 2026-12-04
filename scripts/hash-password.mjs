#!/usr/bin/env node
import { randomBytes, scrypt } from 'node:crypto';
import readline from 'node:readline';

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEY_LENGTH = 64;

function readPasswordFromTty(promptText) {
  return new Promise((resolve) => {
    if (!process.stdin.isTTY) {
      let buffered = '';
      process.stdin.setEncoding('utf8');
      process.stdin.on('data', (chunk) => {
        buffered += chunk;
      });
      process.stdin.on('end', () => resolve(buffered.replace(/\r?\n$/, '')));
      return;
    }

    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
      terminal: true,
    });

    process.stdout.write(promptText);
    const stdin = process.stdin;
    const prevRaw = stdin.isRaw;
    stdin.setRawMode?.(true);

    let value = '';
    const onData = (charBuf) => {
      const ch = charBuf.toString('utf8');
      if (ch === '\r' || ch === '\n') {
        stdin.setRawMode?.(Boolean(prevRaw));
        stdin.removeListener('data', onData);
        rl.close();
        process.stdout.write('\n');
        resolve(value);
      } else if (ch === '\u0003') {
        stdin.setRawMode?.(Boolean(prevRaw));
        process.stdout.write('\nCancelled.\n');
        process.exit(1);
      } else if (ch === '\u007f' || ch === '\b') {
        if (value.length > 0) value = value.slice(0, -1);
      } else {
        value += ch;
      }
    };

    stdin.on('data', onData);
  });
}

function hashScrypt(password) {
  return new Promise((resolve, reject) => {
    const salt = randomBytes(16);
    scrypt(
      password,
      salt,
      KEY_LENGTH,
      { N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P, maxmem: 32 * 1024 * 1024 },
      (err, derived) => {
        if (err) reject(err);
        else resolve(`scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString('hex')}$${derived.toString('hex')}`);
      },
    );
  });
}

const password = await readPasswordFromTty('Enter password to hash (input hidden): ');
if (!password || password.length < 8) {
  console.error('Error: Provide a password with at least 8 characters.');
  process.exit(1);
}

const hash = await hashScrypt(password);
console.log('\nGenerated scrypt hash (set as SUPER_ADMIN_PASSWORD_HASH in .env.local):');
console.log(hash);
