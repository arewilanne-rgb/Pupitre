package fr.pupitre.atelier

/**
 * Découpe un flux MIDI brut en messages (statut, donnée 1, donnée 2), en gardant l'état d'un appel
 * à l'autre : un message peut arriver coupé en deux paquets USB, et le « running status » est respecté.
 * Les messages système exclusifs et temps réel sont ignorés.
 */
class MidiStreamParser {
    private var running = 0
    private var status = 0
    private var expected = 0
    private var count = 0
    private var first = 0
    private var sysex = false

    @Synchronized
    fun feed(bytes: ByteArray, offset: Int, length: Int, emit: (Int, Int, Int) -> Unit) {
        var i = offset
        val end = offset + length
        while (i < end) {
            val b = bytes[i].toInt() and 0xff
            i++
            if (b >= 0xf8) continue // horloge et temps réel
            if (b >= 0x80) {
                count = 0
                if (b < 0xf0) {
                    sysex = false
                    running = b
                    status = b
                    expected = if ((b and 0xf0) == 0xc0 || (b and 0xf0) == 0xd0) 1 else 2
                } else {
                    running = 0
                    sysex = b == 0xf0
                    status = b
                    expected = when (b) { 0xf1, 0xf3 -> 1; 0xf2 -> 2; else -> 0 }
                }
                continue
            }
            if (sysex || expected == 0) continue
            if (count == 0) first = b
            count++
            if (count == expected) {
                if (status in 0x80..0xef) emit(status, first, if (expected == 2) b else 0)
                count = 0
                if (running == 0) expected = 0
            }
        }
    }
}


