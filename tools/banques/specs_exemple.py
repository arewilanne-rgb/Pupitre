VC = 'vcsl'; VS = 'vsco'
P = lambda name, repo, folder, loud, soft=None, dur=2.7, decay=False, lo=0, hi=127, must=None, avoid=None, step=0: dict(kind='pitched', name=name, repo=repo, folder=folder, loud=loud, soft=soft, dur=dur, decay=decay, lo=lo, hi=hi, must=must, avoid=avoid, step=step)
F = lambda name, repo, folder, files, dur=3, soft=None, transpose=False: dict(kind='fixed', name=name, repo=repo, folder=folder, files=files, soft=soft, dur=dur, transpose=transpose)
SPECS = [
  P('pk_vln_trem', VS, 'Strings/Solo Violin/Trem', ['_v2_'], ['_v1_']),
  P('pk_cb_pizz', VS, 'Strings/Solo Contrabass/Pizz', ['_v3_rr1', '_v1_rr1'], None, dur=1.8, decay=True, step=3),
  P('pk_cb_spic', VS, 'Strings/Solo Contrabass/Spic', ['_v3_rr1', '_v1_rr1'], None, dur=1.0, decay=True, step=3),
  P('pk_strumstick', VC, 'Chordophones/Composite Chordophones/Strumstick/Finger', ['_vl3_'], ['_vl1_'], dur=2.5, decay=True, step=3),
  P('pk_dantranh_trem', VC, 'Chordophones/Zithers/Dan Tranh/Tremolo', ['_Trem_1'], None),
  P('pk_clavisynth', VC, 'Electrophones/TX81Z/Clavisynth', ['_vl3'], None, dur=2.2, decay=True, lo=24, hi=88),
  P('pk_recalto', VC, 'Aerophones/Edge-blown Aerophones/Baroque Alto Recorder/SusVib', ['_rr1_'], None),
  P('pk_psaltpluck', VC, 'Chordophones/Zithers/Psaltery, Bowed and Plucked/Pluck', ['_Pluck_'], None, dur=2.5, decay=True),
  P('pk_kawai', VC, 'Chordophones/Zithers/Grand Piano, Kawai/Sustains', ['_v3_'], ['_v1_'], dur=3.2, decay=True, step=4),
  F('pk_dtfx', VC, 'Chordophones/Zithers/Dan Tranh', ['Gliss_Up_Med_ff_1.wav', 'Gliss_Dwn_Med_ff_1.wav', 'Gliss_Up_Swl_ff_1.wav', 'Gliss_Dwn_Swl_ff_1.wav', 'FX_01.wav', 'FX_18.wav', 'FX_30.wav'], dur=4),
  F('pk_whistles', VC, 'Aerophones/Edge-blown Aerophones', ['Main_TrainLow_Sus-001.wav', 'Main_TrainLow_Fall-001.wav', 'Main_TrainLow_Double-001.wav', 'Main_TrainMed_Short-001.wav', 'Main_BallWhistle_Long-001.wav', 'Main_BallWhistle_Short-001.wav'], dur=3),
]


