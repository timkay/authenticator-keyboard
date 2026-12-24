import com.thingcontrol.authenticatorkeyboard.BackupCipher;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.util.Arrays;

/** Synthetic data only; never reads a real account store. */
public final class BackupCipherVectors {
    interface Operation { void run() throws Exception; }

    private static void rejects(String description, Operation operation) throws Exception {
        try { operation.run(); }
        catch (GeneralSecurityException | IllegalArgumentException expected) { return; }
        throw new AssertionError("Accepted " + description);
    }

    public static void main(String[] args) throws Exception {
        byte[] original = "{\"format\":\"test\",\"secret\":\"SYNTHETIC-TEST-SEED\"}".getBytes(StandardCharsets.UTF_8);
        char[] password = "a-long-unique-test-password".toCharArray();
        byte[] first = BackupCipher.encrypt(original, password);
        byte[] second = BackupCipher.encrypt(original, password);
        if (!Arrays.equals(original, BackupCipher.decrypt(first, password))) throw new AssertionError("Round trip changed data");
        if (Arrays.equals(first, second)) throw new AssertionError("Salt and IV were reused");
        if (new String(first, StandardCharsets.ISO_8859_1).contains("SYNTHETIC-TEST-SEED")) throw new AssertionError("Plaintext leaked");
        if (ByteBuffer.wrap(first, 8, 4).getInt() != 600_000) throw new AssertionError("KDF strength changed");
        rejects("wrong password", () -> BackupCipher.decrypt(first, "a-different-test-password".toCharArray()));
        for (int position : new int[]{0, 8, 12, 28, 40, first.length - 1}) {
            byte[] modified = first.clone();
            modified[position] ^= 1;
            rejects("modified header/ciphertext at " + position, () -> BackupCipher.decrypt(modified, password));
        }
        rejects("truncation", () -> BackupCipher.decrypt(Arrays.copyOf(first, first.length - 1), password));
        rejects("short file", () -> BackupCipher.decrypt(new byte[20], password));
        rejects("oversized file", () -> BackupCipher.decrypt(new byte[BackupCipher.MAX_FILE + 1], password));
        rejects("oversized plaintext", () -> BackupCipher.encrypt(new byte[BackupCipher.MAX_PLAINTEXT + 1], password));
        rejects("empty plaintext", () -> BackupCipher.encrypt(new byte[0], password));
        rejects("weak export password", () -> BackupCipher.encrypt(original, "short".toCharArray()));
        rejects("unbounded password", () -> BackupCipher.decrypt(first, new char[1025]));
        System.out.println("Authenticator backup: round trip, randomization, wrong password, authenticated header/ciphertext, and bounds passed.");
    }
}
