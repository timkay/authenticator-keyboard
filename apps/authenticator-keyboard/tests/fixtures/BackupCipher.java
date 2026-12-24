package com.thingcontrol.authenticatorkeyboard;

import java.nio.ByteBuffer;
import java.security.GeneralSecurityException;
import java.security.SecureRandom;
import java.util.Arrays;
import javax.crypto.Cipher;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.PBEKeySpec;
import javax.crypto.spec.SecretKeySpec;

/** Portable password-encrypted backup format; it never writes files. */
public final class BackupCipher {
    private static final byte[] MAGIC = {'A', 'U', 'T', 'H', 'B', 'K', '0', '1'};
    private static final int ITERATIONS = 600_000;
    private static final int HEADER_SIZE = 8 + 4 + 16 + 12;
    public static final int MAX_PLAINTEXT = 1024 * 1024;
    public static final int MAX_FILE = HEADER_SIZE + MAX_PLAINTEXT + 16;

    private BackupCipher() {}

    public static byte[] encrypt(byte[] plaintext, char[] password) throws GeneralSecurityException {
        checkPassword(password);
        if (password.length < 12) throw new IllegalArgumentException("Use at least 12 characters for your backup password.");
        if (plaintext.length == 0 || plaintext.length > MAX_PLAINTEXT)
            throw new IllegalArgumentException("The account backup is too large.");
        byte[] salt = new byte[16], iv = new byte[12];
        SecureRandom random = new SecureRandom();
        random.nextBytes(salt);
        random.nextBytes(iv);
        byte[] header = ByteBuffer.allocate(HEADER_SIZE).put(MAGIC).putInt(ITERATIONS).put(salt).put(iv).array();
        byte[] ciphertext = crypt(Cipher.ENCRYPT_MODE, plaintext, password, salt, iv, header);
        return ByteBuffer.allocate(header.length + ciphertext.length).put(header).put(ciphertext).array();
    }

    public static byte[] decrypt(byte[] file, char[] password) throws GeneralSecurityException {
        checkPassword(password);
        if (file.length < HEADER_SIZE + 17 || file.length > MAX_FILE)
            throw new IllegalArgumentException("This is not a supported Authenticator Keyboard backup.");
        ByteBuffer input = ByteBuffer.wrap(file);
        byte[] magic = new byte[MAGIC.length], salt = new byte[16], iv = new byte[12];
        input.get(magic);
        // Fixed format parameters reject attacker-selected, unbounded KDF work.
        if (!Arrays.equals(magic, MAGIC) || input.getInt() != ITERATIONS)
            throw new IllegalArgumentException("This is not a supported Authenticator Keyboard backup.");
        input.get(salt);
        input.get(iv);
        byte[] ciphertext = Arrays.copyOfRange(file, HEADER_SIZE, file.length);
        return crypt(Cipher.DECRYPT_MODE, ciphertext, password, salt, iv, Arrays.copyOf(file, HEADER_SIZE));
    }

    private static void checkPassword(char[] password) {
        if (password == null || password.length == 0 || password.length > 1024)
            throw new IllegalArgumentException("Enter a backup password (up to 1,024 characters).");
    }

    private static byte[] crypt(int mode, byte[] input, char[] password, byte[] salt, byte[] iv, byte[] header)
            throws GeneralSecurityException {
        PBEKeySpec spec = new PBEKeySpec(password, salt, ITERATIONS, 256);
        byte[] key = null;
        try {
            key = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).getEncoded();
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(mode, new SecretKeySpec(key, "AES"), new GCMParameterSpec(128, iv));
            cipher.updateAAD(header);
            return cipher.doFinal(input);
        } finally {
            spec.clearPassword();
            if (key != null) Arrays.fill(key, (byte) 0);
        }
    }
}
