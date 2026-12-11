
# 3.29.40 : messages MIDI regroupés. Avant, chaque paquet reçu postait sa propre tâche sur le fil de l'interface
# (evaluateJavascript) : une molette de modulation en mouvement en empilait des centaines. Les messages s'ajoutent
# maintenant à un tampon ; une seule tâche est postée tant que la précédente n'a pas vidé le tampon. Aucun délai ajouté.
.field midiPending:Ljava/lang/StringBuilder;

.field midiPosted:Z

.method queueMidi(Ljava/lang/String;)V
    .registers 6

    monitor-enter p0

    :try_start_0
    iget-object v0, p0, Lfr/pupitre/atelier/MainActivity;->midiPending:Ljava/lang/StringBuilder;

    if-nez v0, :have

    new-instance v0, Ljava/lang/StringBuilder;

    invoke-direct {v0}, Ljava/lang/StringBuilder;-><init>()V

    iput-object v0, p0, Lfr/pupitre/atelier/MainActivity;->midiPending:Ljava/lang/StringBuilder;

    :have
    invoke-virtual {v0, p1}, Ljava/lang/StringBuilder;->append(Ljava/lang/String;)Ljava/lang/StringBuilder;

    iget-boolean v1, p0, Lfr/pupitre/atelier/MainActivity;->midiPosted:Z

    if-nez v1, :done

    const/4 v1, 0x1

    iput-boolean v1, p0, Lfr/pupitre/atelier/MainActivity;->midiPosted:Z

    iget-object v1, p0, Lfr/pupitre/atelier/MainActivity;->webView:Landroid/webkit/WebView;

    new-instance v2, Lfr/pupitre/atelier/MainActivity$MidiFlush;

    invoke-direct {v2, p0}, Lfr/pupitre/atelier/MainActivity$MidiFlush;-><init>(Lfr/pupitre/atelier/MainActivity;)V

    invoke-virtual {v1, v2}, Landroid/webkit/WebView;->post(Ljava/lang/Runnable;)Z

    :done
    nop
    :try_end_0
    .catchall {:try_start_0 .. :try_end_0} :catchall_0

    monitor-exit p0

    return-void

    :catchall_0
    move-exception v3

    :try_start_1
    monitor-exit p0
    :try_end_1
    .catchall {:try_start_1 .. :try_end_1} :catchall_0

    throw v3
.end method

.method takeMidi()Ljava/lang/String;
    .registers 5

    monitor-enter p0

    :try_start_0
    const/4 v1, 0x0

    iput-boolean v1, p0, Lfr/pupitre/atelier/MainActivity;->midiPosted:Z

    iget-object v0, p0, Lfr/pupitre/atelier/MainActivity;->midiPending:Ljava/lang/StringBuilder;

    if-nez v0, :have

    const-string v2, ""

    goto :out

    :have
    invoke-virtual {v0}, Ljava/lang/StringBuilder;->toString()Ljava/lang/String;

    move-result-object v2

    invoke-virtual {v0, v1}, Ljava/lang/StringBuilder;->setLength(I)V

    :out
    nop
    :try_end_0
    .catchall {:try_start_0 .. :try_end_0} :catchall_0

    monitor-exit p0

    return-object v2

    :catchall_0
    move-exception v3

    :try_start_1
    monitor-exit p0
    :try_end_1
    .catchall {:try_start_1 .. :try_end_1} :catchall_0

    throw v3
.end method

.method flushMidi()V
    .registers 4

    invoke-virtual {p0}, Lfr/pupitre/atelier/MainActivity;->takeMidi()Ljava/lang/String;

    move-result-object v0

    invoke-virtual {v0}, Ljava/lang/String;->length()I

    move-result v1

    if-eqz v1, :empty

    iget-object v1, p0, Lfr/pupitre/atelier/MainActivity;->webView:Landroid/webkit/WebView;

    const/4 v2, 0x0

    invoke-virtual {v1, v0, v2}, Landroid/webkit/WebView;->evaluateJavascript(Ljava/lang/String;Landroid/webkit/ValueCallback;)V

    :empty
    return-void
.end method


