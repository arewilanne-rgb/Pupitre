package fr.pupitre.atelier;

/**
 * Découpe un flux MIDI brut en messages (statut, donnée 1, donnée 2), en gardant l'état d'un appel
 * à l'autre : un message peut arriver coupé en deux paquets USB, et le « running status » est respecté.
 * Les messages système exclusifs et temps réel sont ignorés.
 */
public class MidiStreamParser {
    public interface Emit { void emit(int status, int d1, int d2); }

    private int running = 0, status = 0, expected = 0, count = 0, first = 0;
    private boolean sysex = false;

    public synchronized void feed(byte[] bytes, int offset, int length, Emit emit) {
        int end = offset + length;
        for (int i = offset; i < end; i++) {
            int b = bytes[i] & 0xff;
            if (b >= 0xf8) continue; // horloge et temps réel
            if (b >= 0x80) {
                count = 0;
                if (b < 0xf0) {
                    sysex = false;
                    running = b;
                    status = b;
                    int type = b & 0xf0;
                    expected = (type == 0xc0 || type == 0xd0) ? 1 : 2;
                } else {
                    running = 0;
                    sysex = b == 0xf0;
                    status = b;
                    expected = (b == 0xf1 || b == 0xf3) ? 1 : (b == 0xf2 ? 2 : 0);
                }
                continue;
            }
            if (sysex || expected == 0) continue;
            if (count == 0) first = b;
            count++;
            if (count == expected) {
                if (status >= 0x80 && status <= 0xef) emit.emit(status, first, expected == 2 ? b : 0);
                count = 0;
                if (running == 0) expected = 0;
            }
        }
    }
}


