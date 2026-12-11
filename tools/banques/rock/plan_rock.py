import re, json, collections
mk = open('mk_files.txt').read().split()
vd = open('vd_files.txt').read().split()
NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']
def mkname(m): return NAMES[m % 12] + str(m // 12 - 1)
MK = {  # jeu : (instrument MusyngKite, plage, durée, décroissant)
  'pk_egt_clean': ('electric_guitar_clean', 40, 88, 2.7, True),
  'pk_egt_muted': ('electric_guitar_muted', 40, 84, 1.2, True),
  'pk_egt_crunch': ('overdriven_guitar', 40, 88, 2.7, False),
  'pk_egt_dist': ('distortion_guitar', 40, 88, 2.7, False),
  'pk_egt_harm': ('guitar_harmonics', 52, 92, 2.5, True),
  'pk_eb_finger': ('electric_bass_finger', 28, 64, 2.2, True),
  'pk_eb_pick': ('electric_bass_pick', 28, 64, 2.2, True),
  'pk_eb_fretless': ('fretless_bass', 28, 64, 2.5, False),
  'pk_eb_slap': ('slap_bass_1', 28, 64, 1.8, True),
  'pk_org_rock': ('rock_organ', 36, 96, 2.7, False),
  'pk_org_drawbar': ('drawbar_organ', 36, 96, 2.7, False),
  'pk_ep_rhodes': ('electric_piano_1', 28, 100, 3.0, True),
  'pk_clavinet': ('clavinet', 36, 96, 2.0, True),
  'pk_lead_saw': ('lead_2_sawtooth', 48, 96, 2.7, False),
}
plan = {'mk': {}, 'drums': []}
fetch = set()
for name, (inst, lo, hi, dur, decay) in MK.items():
    keys = []
    for m in range(lo, hi + 1, 4):
        p = f'MusyngKite/{inst}-mp3/{mkname(m)}.mp3'
        if p in mk: keys.append(m); fetch.add(p)
    plan['mk'][name] = {'inst': inst, 'keys': keys, 'dur': dur, 'decay': decay}
# batterie : articulation → micros pondérés
W_KICK = {'kickmic': 1.0, 'oh': 0.45, 'room': 0.4}
W_SN = {'snaremic': 1.0, 'oh': 0.55, 'room': 0.4}
W_TOM = {'mid': 0.8, 'oh': 0.7, 'room': 0.45}
W_HH = {'oh': 0.9, 'mid': 0.5, 'room': 0.3}
W_CY = {'oh': 1.0, 'room': 0.4}
KIT = [(36, 'kick', 'kick_snon', W_KICK, 'Grosse caisse'), (37, 'snare', 'snare_crossstick', W_SN, 'Bord de caisse'), (38, 'snare', 'snare_center', W_SN, 'Caisse claire'),
       (39, 'snare', 'snare_rimshot', W_SN, 'Rimshot'), (40, 'snare', 'snare_offcenter', W_SN, 'Caisse claire (bord)'), (41, 'ltom', 'ltom_center', W_TOM, 'Tom basse'),
       (42, 'hh', 'hh_closed', W_HH, 'Charleston fermé'), (43, 'ltom', 'ltom_rimshot', W_TOM, 'Tom basse (rimshot)'), (44, 'hh', 'hh_pedal', W_HH, 'Charleston au pied'),
       (45, 'htom', 'htom_center', W_TOM, 'Tom aigu'), (46, 'hh', 'hh_open', W_HH, 'Charleston ouvert'), (47, 'htom', 'htom_offcenter', W_TOM, 'Tom aigu (bord)'),
       (48, 'hh', 'hh_half', W_HH, 'Charleston mi-ouvert'), (49, 'crash', 'crash_crash', W_CY, 'Crash'), (50, 'snare', 'snare_flam', W_SN, 'Fla'),
       (51, 'ride', 'ride_ride', W_CY, 'Ride'), (52, 'crash', 'crash_sizzle', W_CY, 'Crash grésillante'), (53, 'ride', 'ride_bell', W_CY, 'Cloche de ride'),
       (54, 'snare', 'snare_buzz', W_SN, 'Caisse claire écrasée'), (55, 'hh', 'hh_splash', W_HH, 'Splash de charleston'), (56, 'snare', 'snare_roll', W_SN, 'Roulement'),
       (57, 'flatride', 'flatride_crash', W_CY, 'Crash plate')]
DUR = {'kick': 1.6, 'snare': 1.6, 'ltom': 2.2, 'htom': 2.0, 'hh': 1.4, 'crash': 4.5, 'ride': 3.5, 'flatride': 4.5}
for midi, folder, art, weights, label in KIT:
    def files(vl_pick):
        out = {}
        for mic, w in weights.items():
            cands = [f for f in vd if f.startswith(f'Samples/{mic}/{folder}/{mic}_{art}_')]
            if not cands: continue
            vls = sorted({int(m.group(1)) for f in cands for m in [re.search(r'_vl(\d+)', f)] if m})
            if vls:
                vl = vl_pick(vls)
                pick = sorted([f for f in cands if re.search(rf'_vl{vl}(_|\.)', f)])
            else:
                pick = sorted(cands)
            if pick: out[mic] = (pick[0], w)
        return out
    loud = files(lambda v: v[int(len(v) * 0.85)] if len(v) > 8 else v[-1])
    soft = files(lambda v: v[len(v) // 3] if len(v) > 8 else v[max(0, len(v) // 2 - 1)])
    dur = 4.5 if art == 'snare_roll' else DUR[folder]
    plan['drums'].append({'midi': midi, 'label': label, 'loud': loud, 'soft': soft if soft != loud else None, 'dur': dur})
    for d in (loud, soft or {}):
        for f, _ in d.values(): fetch.add(f)
json.dump(plan, open('plan_rock.json', 'w'), indent=1)
open('fetch_mk.txt', 'w').write('\n'.join(sorted(f for f in fetch if f.startswith('MusyngKite'))) + '\n')
open('fetch_vd.txt', 'w').write('\n'.join(sorted(f for f in fetch if f.startswith('Samples'))) + '\n')
print({k: len(v['keys']) for k, v in plan['mk'].items()})
print(len(plan['drums']), 'sons de batterie;', sum(1 for d in plan['drums'] if not d['loud']), 'sans fichier')
for d in plan['drums'][:4]: print(d['midi'], d['label'], {m: f.split('/')[-1] for m, (f, w) in d['loud'].items()})


