.class final Lfr/pupitre/atelier/MainActivity$MidiFlush;
.super Ljava/lang/Object;
.source "MainActivity.java"

# interfaces
.implements Ljava/lang/Runnable;


# 3.29.40 : vide le tampon MIDI regroupé (MainActivity.queueMidi) sur le fil de l'interface
# instance fields
.field final a:Lfr/pupitre/atelier/MainActivity;


# direct methods
.method constructor <init>(Lfr/pupitre/atelier/MainActivity;)V
    .registers 2

    invoke-direct {p0}, Ljava/lang/Object;-><init>()V

    iput-object p1, p0, Lfr/pupitre/atelier/MainActivity$MidiFlush;->a:Lfr/pupitre/atelier/MainActivity;

    return-void
.end method


# virtual methods
.method public run()V
    .registers 2

    iget-object v0, p0, Lfr/pupitre/atelier/MainActivity$MidiFlush;->a:Lfr/pupitre/atelier/MainActivity;

    invoke-virtual {v0}, Lfr/pupitre/atelier/MainActivity;->flushMidi()V

    return-void
.end method


