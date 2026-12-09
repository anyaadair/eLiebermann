# To do

Open jobs on eLiebermann, for Anya and Claude. Tick a box (change `[ ]` to `[x]`) when a job is done, or ask Claude to. The marginal notes have their own list: [MARGINAL-NOTES-TODO.md](MARGINAL-NOTES-TODO.md).

## For Anya: check against the scan

Citations that may be misprints in the *Wörterbuch*, or slips in the transcription. Each one is listed under the entry as "Not yet in the laws database" until it is checked. Pull request #152 found them.

- [ ] **wedd**, "III Atr 12,7": III Æthelred has no 12,7. The words are in III Atr 12 (*lecge … wedd*) and III Atr 7 (*to wedde*), so the print may read "12. 7" (two citations).
- [ ] **Antithese**, "II Cn 8,4" (*don ⁊ forgan*): II Cnut has no 8,4. *forgan* is in II Cn 84, so it may be "84".
- [ ] **li**, "Wl art Fz 1,1" (*la terre Insc; mere 1,1*): the laws database has no Wl art Fz 1,1, only clause 1. Check whether Liebermann's 1,1 is part of clause 1.
- [ ] **Dene**, "ECf 10,33", and **cheminus**, "ECf 12,13": no such ECf clauses; probably misprints (left from the ECf transcription).

## Works cited in the notes to the laws: citations to check

About 340 works that Liebermann cites in his notes to the laws were added to [Authors and Works Cited](https://anyaadair.github.io/eLiebermann/bibAbb.html) in November 2026, with full citations. Some still have something uncertain: a work not identified, a publisher or series number not confirmed, or a question only the printed *Gesetze* can answer.

- [ ] **Go through the list in [CITATIONS-TO-CHECK.md](CITATIONS-TO-CHECK.md).** To find it: on GitHub, open the repository, then the `docs` folder, then `CITATIONS-TO-CHECK.md` (it is next to this file). It has three parts: (1) three questions to check against the scan, (2) works not identified or with no library record, (3) works with one detail to check. Each item links to its entry on the site and to clauses where Liebermann cites it. On the site, the same doubts are in each entry's Note, marked *to check*. When you settle one, tell Claude what you found, and it will correct the entry and tick the box.

## Bosworth–Toller links that are probably wrong

Found while matching headwords to the *Dictionary of Old English* (November 2026): in each case the Bosworth–Toller link led the matching to the wrong DOE word, which suggests the Bosworth–Toller link is wrong too. Check each against Bosworth–Toller and correct or remove it.

- [ ] **[ciricþen](https://anyaadair.github.io/eLiebermann/entry.html?id=ciricthen)**: one of its links is to *cyric-tún* ("churchyard"). Liebermann's word is a church servant: *cyric-þegn*.
- [ ] **[æðel](https://anyaadair.github.io/eLiebermann/entry.html?id=aedel)**: it links to *éðel* ("homeland") as well as *ǽðel*. Liebermann glosses it "adlig, edel" ("noble"), so *éðel* is probably wrong.
- [ ] **[fanna](https://anyaadair.github.io/eLiebermann/entry.html?id=fanna)**: it links to *fana* ("banner"). Liebermann's word is a winnowing fan ("Futterschwinge"): Bosworth–Toller *fann*.
- [ ] **[gebycgean](https://anyaadair.github.io/eLiebermann/entry.html?id=gebycgean)**: all five links are to "bend" (*ge-bígan*, *ge-býgan*, *ge-býgean*, *ge-bégan*, and the Supplement's *ge-bígan*). Liebermann's word means "buy" (*kaufen*; past *gebohte*): Bosworth–Toller *ge-bycgan*.

## English crib of the texts with no translation

About 3,170 clauses had no translation at all, nearly all Latin. An English crib, made with an LLM (Claude, 2026) and labelled so on the clause pages, has been added to all of them (November 2026, pull requests #169–173) with `tools/add-crib.py`, following `tools/crib/BRIEF.md` (texts extracted with `tools/crib/extract.py`).

- [x] Excommunication formulas (Excom I–XIII), ordeal rituals (Iud Dei I–XVI), Duel: 723 texts, Latin and Old English (November 2026).
- [x] Instituta Cnuti: the existing crib (`data/incn-crib.json`) put on its 207 clause pages. The 31 In Cn clauses that are only Liebermann's pointers ("Si quis … — — …; o. S. 295") have none.
- [x] Ps. Cnut de foresta, Libertas Londoniensis, VI Atr Latin paraphrase, Wl art (French and retractatus), Wl Edmr, Cons Cn, App AGu, and the stray Old English rubrics (CHn cor, Af Rb).
- [x] Quadripartitus (Dedicatio, Argumentum, Liber I titles and rubrics, Liber II).
- [x] Leges Edwardi Confessoris and its retractatus.
- [x] Leges Henrici Primi.

- [x] **Hn 33.2 and 33.2a** (fixed November 2026). The text from “illam reformare” to the end of the sentence (Gesetze I, p. 565) had been put at the end of 33.2 when the page was transcribed; it continues 33.2a (“Si uero sine calumpnia recipiatur, et deinceps causam illam reformare …”), as Liebermann’s note in vol. III, p. 321, confirms. Moved there with its footnotes, and the crib of both clauses redone. The letter in “33.2a” is one of the subdivisions Liebermann added within Schmid’s numbering (Vorrede, vol. I), not a separate manuscript version.

**For Anya: doubtful readings in the crib.**

<!-- crib-doubtful -->
145 clauses have a crib that marks a doubtful reading with “[?]”, mostly a corrupt or unusual word in the Latin; a look at the scan may settle some.

- [ ] **Æthelred II** (2): [VI Atr Lat 2](https://anyaadair.github.io/eLiebermann/law.html?id=VI-Atr-Latin-Paraphrase_2), [VI Atr Lat 5.3](https://anyaadair.github.io/eLiebermann/law.html?id=VI-Atr-Latin-Paraphrase_5-3)
- [ ] **Attributed to William I** (6): [Wl art retr 10](https://anyaadair.github.io/eLiebermann/law.html?id=WlArtRetr_10), [Wl art retr 14.2](https://anyaadair.github.io/eLiebermann/law.html?id=WlArtRetr_14-2), [Wl art Fz 3.1](https://anyaadair.github.io/eLiebermann/law.html?id=Wl-art-Frz_3-1), [Wl art Fz 5](https://anyaadair.github.io/eLiebermann/law.html?id=Wl-art-Frz_5), [Wl art Fz 8.2](https://anyaadair.github.io/eLiebermann/law.html?id=Wl-art-Frz_8-2), [Wl art Fz 10](https://anyaadair.github.io/eLiebermann/law.html?id=Wl-art-Frz_10)
- [ ] **Iudicium Dei I: cold-water ordeal ritual** (2): [Iud Dei I 21.3](https://anyaadair.github.io/eLiebermann/law.html?id=IudDeiI_21-3), [Iud Dei I 21.5](https://anyaadair.github.io/eLiebermann/law.html?id=IudDeiI_21-5)
- [ ] **Iudicium Dei II: fire (hot-iron) ordeal ritual** (1): [Iud Dei II 4.2](https://anyaadair.github.io/eLiebermann/law.html?id=IudDeiII_4-2)
- [ ] **Iudicium Dei III: ordeal of the consecrated morsel** (3): [Iud Dei III 1.3](https://anyaadair.github.io/eLiebermann/law.html?id=IudDeiIII_1-3), [Iud Dei III 3](https://anyaadair.github.io/eLiebermann/law.html?id=IudDeiIII_3), [Iud Dei III 3.1](https://anyaadair.github.io/eLiebermann/law.html?id=IudDeiIII_3-1)
- [ ] **Iudicium Dei IV: cauldron (hot-water) ordeal ritual, from Kent and Northumbria (Latin with Old English gloss)** (3): [Iud Dei IV 2](https://anyaadair.github.io/eLiebermann/law.html?id=IudDeiIV_2), [Iud Dei IV 4.4](https://anyaadair.github.io/eLiebermann/law.html?id=IudDeiIV_4-4), [Iud Dei IV 4.5](https://anyaadair.github.io/eLiebermann/law.html?id=IudDeiIV_4-5)
- [ ] **Iudicium Dei V: fire ordeal ritual, from Kent and Northumbria (Latin with Old English gloss)** (3): [Iud Dei V 1.6](https://anyaadair.github.io/eLiebermann/law.html?id=IudDeiV_1-6), [Iud Dei V 2](https://anyaadair.github.io/eLiebermann/law.html?id=IudDeiV_2), [Iud Dei V 2.3](https://anyaadair.github.io/eLiebermann/law.html?id=IudDeiV_2-3)
- [ ] **Iudicium Dei VII: cold-water ordeal ritual (Latin and Old English)** (1): [Iud Dei VII 13A](https://anyaadair.github.io/eLiebermann/law.html?id=IudDeiVII_13A)
- [ ] **Iudicium Dei IX: iron ordeal ritual** (3): [Iud Dei IX 2.2](https://anyaadair.github.io/eLiebermann/law.html?id=IudDeiIX_2-2), [Iud Dei IX 3.7](https://anyaadair.github.io/eLiebermann/law.html?id=IudDeiIX_3-7), [Iud Dei IX 4](https://anyaadair.github.io/eLiebermann/law.html?id=IudDeiIX_4)
- [ ] **Iudicium Dei X: cold-water ordeal ritual** (2): [Iud Dei X 19.3](https://anyaadair.github.io/eLiebermann/law.html?id=IudDeiX_19-3), [Iud Dei X 21.1](https://anyaadair.github.io/eLiebermann/law.html?id=IudDeiX_21-1)
- [ ] **Iudicium Dei XI: iron ordeal ritual** (1): [Iud Dei XI 5.2](https://anyaadair.github.io/eLiebermann/law.html?id=IudDeiXI_5-2)
- [ ] **Iudicium Dei XII: cauldron (hot-water) ordeal ritual** (2): [Iud Dei XII 4.2](https://anyaadair.github.io/eLiebermann/law.html?id=IudDeiXII_4-2), [Iud Dei XII 17.2](https://anyaadair.github.io/eLiebermann/law.html?id=IudDeiXII_17-2)
- [ ] **Iudicium Dei XIII: cold-water ordeal ritual** (1): [Iud Dei XIII 11.1](https://anyaadair.github.io/eLiebermann/law.html?id=IudDeiXIII_11-1)
- [ ] **Iudicium Dei XIV: ordeal of the consecrated morsel** (2): [Iud Dei XIV 4](https://anyaadair.github.io/eLiebermann/law.html?id=IudDeiXIV_4), [Iud Dei XIV 6.1](https://anyaadair.github.io/eLiebermann/law.html?id=IudDeiXIV_6-1)
- [ ] **Excommunicatio I: formula of excommunication** (2): [Excom I 11](https://anyaadair.github.io/eLiebermann/law.html?id=ExcomI_11), [Excom I 20](https://anyaadair.github.io/eLiebermann/law.html?id=ExcomI_20)
- [ ] **Excommunicatio IV: formula of excommunication** (1): [Excom IV 12](https://anyaadair.github.io/eLiebermann/law.html?id=ExcomIV_12)
- [ ] **Excommunicatio VI: formula of excommunication** (1): [Excom VI 15](https://anyaadair.github.io/eLiebermann/law.html?id=ExcomVI_15)
- [ ] **Excommunicatio VIII: formula of excommunication** (1): [Excom VIII 25](https://anyaadair.github.io/eLiebermann/law.html?id=ExcomVIII_25)
- [ ] **Quadripartitus: Dedicatio** (10): [Quadr Ded 1](https://anyaadair.github.io/eLiebermann/law.html?id=QuadrDed_1), [Quadr Ded 11](https://anyaadair.github.io/eLiebermann/law.html?id=QuadrDed_11), [Quadr Ded 13](https://anyaadair.github.io/eLiebermann/law.html?id=QuadrDed_13), [Quadr Ded 14](https://anyaadair.github.io/eLiebermann/law.html?id=QuadrDed_14), [Quadr Ded 16](https://anyaadair.github.io/eLiebermann/law.html?id=QuadrDed_16), [Quadr Ded 20](https://anyaadair.github.io/eLiebermann/law.html?id=QuadrDed_20), [Quadr Ded 21](https://anyaadair.github.io/eLiebermann/law.html?id=QuadrDed_21), [Quadr Ded 27](https://anyaadair.github.io/eLiebermann/law.html?id=QuadrDed_27), [Quadr Ded 30](https://anyaadair.github.io/eLiebermann/law.html?id=QuadrDed_30), [Quadr Ded 34](https://anyaadair.github.io/eLiebermann/law.html?id=QuadrDed_34)
- [ ] **Quadripartitus: Argumentum** (5): [Quadr Arg 5](https://anyaadair.github.io/eLiebermann/law.html?id=QuadrArg_5), [Quadr Arg 11](https://anyaadair.github.io/eLiebermann/law.html?id=QuadrArg_11), [Quadr Arg 12](https://anyaadair.github.io/eLiebermann/law.html?id=QuadrArg_12), [Quadr Arg 15](https://anyaadair.github.io/eLiebermann/law.html?id=QuadrArg_15), [Quadr Arg 22](https://anyaadair.github.io/eLiebermann/law.html?id=QuadrArg_22)
- [ ] **Quadripartitus, Liber I: titles of the laws** (1): [Quadr I IV Atr](https://anyaadair.github.io/eLiebermann/law.html?id=Quadr-I_IV-Atr)
- [ ] **Quadripartitus, Liber I: rubric lists** (5): [Quadr Rb II Cn 51](https://anyaadair.github.io/eLiebermann/law.html?id=Quadr-Rb_II-Cn-51), [Quadr Rb Hundred 8](https://anyaadair.github.io/eLiebermann/law.html?id=Quadr-Rb_Hundred-8), [Quadr Rb VI As 8](https://anyaadair.github.io/eLiebermann/law.html?id=Quadr-Rb_VI-As-8), [Quadr Rb VI As 8.9](https://anyaadair.github.io/eLiebermann/law.html?id=Quadr-Rb_VI-As-8-9), [Quadr Rb EGu 12](https://anyaadair.github.io/eLiebermann/law.html?id=Quadr-Rb_EGu-12)
- [ ] **Quadripartitus, Liber II: Praefatio** (3): [Quadr II Praef 4](https://anyaadair.github.io/eLiebermann/law.html?id=Quadr-II-Praef_4), [Quadr II Praef 11](https://anyaadair.github.io/eLiebermann/law.html?id=Quadr-II-Praef_11), [Quadr II Praef 13](https://anyaadair.github.io/eLiebermann/law.html?id=Quadr-II-Praef_13)
- [ ] **Quadripartitus, Liber II** (1): [Quadr II 17.4](https://anyaadair.github.io/eLiebermann/law.html?id=QuadrII_17-4)
- [ ] **Consiliatio Cnuti** (2): [Cons Cn II 22.1b](https://anyaadair.github.io/eLiebermann/law.html?id=ConsCn_II-22-1b), [Cons Cn III 1](https://anyaadair.github.io/eLiebermann/law.html?id=ConsCn_III-1)
- [ ] **Pseudo-Cnut, Constitutiones de foresta** (4): [Ps Cn for 6](https://anyaadair.github.io/eLiebermann/law.html?id=PsCnFor_6), [Ps Cn for 13](https://anyaadair.github.io/eLiebermann/law.html?id=PsCnFor_13), [Ps Cn for 13.1](https://anyaadair.github.io/eLiebermann/law.html?id=PsCnFor_13-1), [Ps Cn for 33](https://anyaadair.github.io/eLiebermann/law.html?id=PsCnFor_33)
- [ ] **Libertas Londoniensis** (2): [Lib Lond 8.1](https://anyaadair.github.io/eLiebermann/law.html?id=LibLond_8-1), [Lib Lond 8.3](https://anyaadair.github.io/eLiebermann/law.html?id=LibLond_8-3)
- [ ] **Leges Henrici Primi** (60): [Hn 4](https://anyaadair.github.io/eLiebermann/law.html?id=Hn_4), [Hn 5.1](https://anyaadair.github.io/eLiebermann/law.html?id=Hn_5-1), [Hn 5.4](https://anyaadair.github.io/eLiebermann/law.html?id=Hn_5-4), [Hn 5.18b](https://anyaadair.github.io/eLiebermann/law.html?id=Hn_5-18b), [Hn 5.18c](https://anyaadair.github.io/eLiebermann/law.html?id=Hn_5-18c), [Hn 5.20a](https://anyaadair.github.io/eLiebermann/law.html?id=Hn_5-20a), [Hn 6.2a](https://anyaadair.github.io/eLiebermann/law.html?id=Hn_6-2a), [Hn 7.4](https://anyaadair.github.io/eLiebermann/law.html?id=Hn_7-4), [Hn 8.4](https://anyaadair.github.io/eLiebermann/law.html?id=Hn_8-4), [Hn 9.6](https://anyaadair.github.io/eLiebermann/law.html?id=Hn_9-6), [Hn 10.1](https://anyaadair.github.io/eLiebermann/law.html?id=Hn_10-1), [Hn 11.5](https://anyaadair.github.io/eLiebermann/law.html?id=Hn_11-5), [Hn 11.14](https://anyaadair.github.io/eLiebermann/law.html?id=Hn_11-14), [Hn 11.14a](https://anyaadair.github.io/eLiebermann/law.html?id=Hn_11-14a), [Hn 18](https://anyaadair.github.io/eLiebermann/law.html?id=Hn_18), [Hn 21](https://anyaadair.github.io/eLiebermann/law.html?id=Hn_21), [Hn 22.1](https://anyaadair.github.io/eLiebermann/law.html?id=Hn_22-1), [Hn 23.2](https://anyaadair.github.io/eLiebermann/law.html?id=Hn_23-2), [Hn 29.1c](https://anyaadair.github.io/eLiebermann/law.html?id=Hn_29-1c), [Hn 29.2a](https://anyaadair.github.io/eLiebermann/law.html?id=Hn_29-2a), [Hn 33.2](https://anyaadair.github.io/eLiebermann/law.html?id=Hn_33-2), [Hn 33.2a](https://anyaadair.github.io/eLiebermann/law.html?id=Hn_33-2a), [Hn 36.1d](https://anyaadair.github.io/eLiebermann/law.html?id=Hn_36-1d), [Hn 45.5](https://anyaadair.github.io/eLiebermann/law.html?id=Hn_45-5), [Hn 51.7c](https://anyaadair.github.io/eLiebermann/law.html?id=Hn_51-7c), [Hn 51.8](https://anyaadair.github.io/eLiebermann/law.html?id=Hn_51-8), [Hn 52.2](https://anyaadair.github.io/eLiebermann/law.html?id=Hn_52-2), [Hn 53.3](https://anyaadair.github.io/eLiebermann/law.html?id=Hn_53-3), [Hn 56.7](https://anyaadair.github.io/eLiebermann/law.html?id=Hn_56-7), [Hn 57.2](https://anyaadair.github.io/eLiebermann/law.html?id=Hn_57-2), [Hn 59.1a](https://anyaadair.github.io/eLiebermann/law.html?id=Hn_59-1a), [Hn 59.21](https://anyaadair.github.io/eLiebermann/law.html?id=Hn_59-21), [Hn 59.23](https://anyaadair.github.io/eLiebermann/law.html?id=Hn_59-23), [Hn 61.6](https://anyaadair.github.io/eLiebermann/law.html?id=Hn_61-6), [Hn 61.19](https://anyaadair.github.io/eLiebermann/law.html?id=Hn_61-19), [Hn 62.1](https://anyaadair.github.io/eLiebermann/law.html?id=Hn_62-1), [Hn 63.1](https://anyaadair.github.io/eLiebermann/law.html?id=Hn_63-1), [Hn 64.2](https://anyaadair.github.io/eLiebermann/law.html?id=Hn_64-2), [Hn 64.6b](https://anyaadair.github.io/eLiebermann/law.html?id=Hn_64-6b), [Hn 66.6b](https://anyaadair.github.io/eLiebermann/law.html?id=Hn_66-6b), [Hn 67.2](https://anyaadair.github.io/eLiebermann/law.html?id=Hn_67-2), [Hn 70.4](https://anyaadair.github.io/eLiebermann/law.html?id=Hn_70-4), [Hn 70.7a](https://anyaadair.github.io/eLiebermann/law.html?id=Hn_70-7a), [Hn 76.5a](https://anyaadair.github.io/eLiebermann/law.html?id=Hn_76-5a), [Hn 78.2](https://anyaadair.github.io/eLiebermann/law.html?id=Hn_78-2), [Hn 78.2c](https://anyaadair.github.io/eLiebermann/law.html?id=Hn_78-2c), [Hn 78.5](https://anyaadair.github.io/eLiebermann/law.html?id=Hn_78-5), [Hn 79.5](https://anyaadair.github.io/eLiebermann/law.html?id=Hn_79-5), [Hn 80.3](https://anyaadair.github.io/eLiebermann/law.html?id=Hn_80-3), [Hn 80.6a](https://anyaadair.github.io/eLiebermann/law.html?id=Hn_80-6a), [Hn 80.9a](https://anyaadair.github.io/eLiebermann/law.html?id=Hn_80-9a), [Hn 80.12](https://anyaadair.github.io/eLiebermann/law.html?id=Hn_80-12), [Hn 82.2b](https://anyaadair.github.io/eLiebermann/law.html?id=Hn_82-2b), [Hn 83.6](https://anyaadair.github.io/eLiebermann/law.html?id=Hn_83-6), [Hn 83.7](https://anyaadair.github.io/eLiebermann/law.html?id=Hn_83-7), [Hn 87.8](https://anyaadair.github.io/eLiebermann/law.html?id=Hn_87-8), [Hn 88.3b](https://anyaadair.github.io/eLiebermann/law.html?id=Hn_88-3b), [Hn 88.18a](https://anyaadair.github.io/eLiebermann/law.html?id=Hn_88-18a), [Hn 92.19a](https://anyaadair.github.io/eLiebermann/law.html?id=Hn_92-19a), [Hn 94.2](https://anyaadair.github.io/eLiebermann/law.html?id=Hn_94-2)
- [ ] **Leges Edwardi Confessoris** (10): [ECf 13.1 A](https://anyaadair.github.io/eLiebermann/law.html?id=ECf_13-1-A), [ECf 26](https://anyaadair.github.io/eLiebermann/law.html?id=ECf_26), [ECf 32 B 5](https://anyaadair.github.io/eLiebermann/law.html?id=ECf_32-B-5), [ECf 32 B 11](https://anyaadair.github.io/eLiebermann/law.html?id=ECf_32-B-11), [ECf 32 B 13](https://anyaadair.github.io/eLiebermann/law.html?id=ECf_32-B-13), [ECf 32 C 1](https://anyaadair.github.io/eLiebermann/law.html?id=ECf_32-C-1), [ECf 32 D 3](https://anyaadair.github.io/eLiebermann/law.html?id=ECf_32-D-3), [ECf 32 D 5](https://anyaadair.github.io/eLiebermann/law.html?id=ECf_32-D-5), [ECf 33](https://anyaadair.github.io/eLiebermann/law.html?id=ECf_33), [ECf 34.2b](https://anyaadair.github.io/eLiebermann/law.html?id=ECf_34-2b)
- [ ] **Leges Edwardi Confessoris: retractatus** (5): [ECf retr 8.2a](https://anyaadair.github.io/eLiebermann/law.html?id=ECfRetr_8-2a), [ECf retr 33](https://anyaadair.github.io/eLiebermann/law.html?id=ECfRetr_33), [ECf retr 38.1a](https://anyaadair.github.io/eLiebermann/law.html?id=ECfRetr_38-1a), [ECf retr 39.1a](https://anyaadair.github.io/eLiebermann/law.html?id=ECfRetr_39-1a), [ECf retr 39.2](https://anyaadair.github.io/eLiebermann/law.html?id=ECfRetr_39-2)
<!-- /crib-doubtful -->

## bocland: Latin translations (suggestion #31)

The links go to the right clauses: the Instituta (In Cn), Quadripartitus (Q) and Consiliatio (Cons Cn) texts are columns on those clause pages. Two things are wrong:

- [ ] **Highlighting.** After "— Erklärt als allodium …", every link highlights *boclondum* instead of the Latin word Liebermann gives (allodium, testamentalis, libera terra, hereditatis, hereditate, feudum). Proposed: in his translation passages ("übersetzt X Q", "Erklärt als X … In", "X übsnd"), highlight the Latin word X. This applies across the dictionary, so it would be tested on every entry first.
- [ ] **Label.** The citation list calls the Instituta's own clause "II Cn 15,1b". II Cnut has no 15,1b: it is one of the translator's additions. Proposed: list it as "In Cn II 15,1b".

Waiting for Anya's go-ahead (see the comment on suggestion #31).

## "Cons" unlinked in about 180 entries

- [ ] Liebermann's "Cons" after a citation (for example "Hu 8 Cons", "II Cn 45,3 Cons") means the Consiliatio Cnuti's text of that passage. It is linked in *purgamen* (pull request #152) but is plain text in about 180 other entries, while "In" (Instituta) is linked everywhere. Link them all to the Consiliatio Cnuti, as "In" is, and check that the citations around them still link.

## Leges Henrici: manuscript list

- [ ] The Hn clause files list only "Lat" as a witness, so the law-code page shows no Leges Henrici manuscripts, though Liebermann's notes cite many. Add his Hn manuscripts (Gesetze I p. 547 and his notes) to the files' witness lists, so they appear on the page (pull request #189 shows only manuscripts the files list).

## Letter D: editor's decisions to review (D review, Dec 2026)

Made from the reviewer's queries on the D entries (pull request "D review"). Each is marked on the entry with an editor's note or a change note; check them against the scans.

- [ ] **decimatio, denarius**: Liebermann's "II Eg Insc Q" is the Quadripartitus headings of II Eg in his notes (a list of rubrics in M, Hk, Br), which the laws database does not yet have. *decimatio* now links to II Eg 1,1 (where the Quadripartitus has *decimatio*); *denarius* still links to II Eg Insc. Both have an editor's note. Revisit if the notes are added.
- [ ] **dedenz**: "6,1 (5,2); 3,4" read as Leis Wl (the words are there; Wl art Fz has no 3,4), with an editor's note. Check the print: does Liebermann's text name Leis Wl again before 6,1?
- [ ] **dom**: "III Eg 3 Insc Ld" listed as III Eg 3 (Lambarde's rubric there, in Liebermann's note); "Af Rb Einl" linked to the heading before Alfred's rubrics.
- [ ] **decanus**: "retr 27" linked to ECf retr 27,2.
- [ ] **Dene**: "Danorum lex ECf 10,33" is not linked: ECf 10 has no 33. Check the print (perhaps ECf 30,3 or 33).
- [ ] **dæghwamlice**: "Iud Dei VII 2" — the reviewer could not find the word there (Latin only); left as printed.
- [ ] **II Cn 55**: Liebermann's text has "driuc" once and "driue" three times; check p. 348 for "driuc".
- [ ] Hand links made for citations the rules miss (Leis Wl after a siglum in French entries, In Cn cited by book, numbers after a German-only meaning): dedenz, departir, derainer, dudzime, despectus, defendere, defendre, duellum, dominium, divisa, dema, dominicatus, decimare. A rule for each pattern would catch the same thing in other letters.

## Highlighting: every form of a word, or only the form cited? (D review, Dec 2026)

Anya's decision (9 Dec 2026): **stay conservative for now**: a link marks the form Liebermann cites and close spellings of it, as before. Reconsider later.

What has been done so far:
- *beon* is the only word whose link marks every form (*is, wæs, sind, bið* …): a list of its forms in `data/link-highlights.json` ("_forms"), marked only in the Old English text (Dad's B list, PR #252).
- The spelling tolerance for dictionary links is kept cautious: rules are added only when certain (i/y/ie; e/æ/ea/eo/io; c/k; single/double consonants; u = v).
- Short words are matched strictly (*beo* does not catch *be*); German notes are searched strictly, and the German translation is not marked from links.
- The Latin word Liebermann gives as a translation is marked as well (PR #163); French entries have no highlighting for now.

What the D review found (about 95 of its 169 queries), for when this is reconsidered:
- [ ] **Forms that don't look like the headword are not marked**: *don* (dyde, dydon, deð, doð, dest, gedo), *dearr* (durran, durron, dorste), *dæd* (deda), *dæg* (daga), *Deus* (Dei, deos), *dux* (ducis, ducem), *dos* (dotem, dotibus), *dies* (diem), *Dene* in Latin texts (Dani, Danorum, Danis, Danos), the *deofol* words in the glosses. A "_forms" list for each, as for *beon*, would mark them all. This would also end the cases where the same clause has *do* marked from one citation and not from another (the form marked depends on the word before each citation).
- [ ] **Compounds are not marked**: *freolsdægum*, *mæssedæg*, *Domesdæg*, *undeoror*.
- [ ] **Wrong words are marked**: the guessed spellings are too loose for short words and cross languages: *dominus/domino* for *dom*, *ducis* for *Dacus*, *dieselbe* (German note) for *dies*, *demi* for *dominicus*, *deope* for *deore*, *dear* for *deorne*, *discedant* for *dyscolus*, *decimationes* for *decarii*, *dederit* for *deducat*, *lage* for *Dena lagu*. Proposed: guess spellings only in the texts of the entry's own language, and a stricter rule for short words, tested over the whole dictionary.
- [ ] **Special texts**: the glosses written above the line in Iud Dei IV and V (*diobul, doest, divoles*), Gobbitt's line-break mark inside a word (*dra|gan*), and words in Liebermann's footnotes (*Danelaga*, *dunt*, *dehorh*).
- [ ] A name supplied only in Liebermann's German (*David* for Grið 22, "sceaphyrde to cynge"): mark the German?

## Letter C, part 2 (Dad's list, Dec 2026): left for later

Done in the pull request "Dad's list C, part 2": Liebermann's slips and wrong targets, unlinked citations, the clearest wrong highlights (rules with "only" in `data/link-highlights.json`), and spellings of the cited word that were missed. Two rules now apply across the dictionary: "Ine 62 Rb" / "Af 6 Rb" is the rubric (Ine Rb 62), and "ECf 11,2 retr" is ECf retr 11,2.

Still to do or decide:
- [ ] **Forms of a word not marked** (kept conservative, see the highlighting section above): *cyrcan, circan, cyrcean* (cirice); *cyng, cing, cyncg, cininges, ciningces, kininges* (cyning); *com, cóm, cwom, becom, come, cyme, cymð* (cuman); *can, cann, cuðe, cuðon* (cunnan); *cwædon, gecwædon, cwædan, cwæden* (cweðan); *cwicne, cucne, cucum, cwicum* (cwic); *cyðan, cydde, cyddon* (cyðan); *durh* forms in *colpe* (Leis Wl I 11, 11,2), *communicare* (Iud Dei), *communio* (In Cn); *cyningæde*; *Danelaga*-type words in notes.
- [ ] **Gobbitt's line-break mark inside a word** (*cimb|iren* Ger 15) and the **glosses above the line** in Iud Dei IV and V (*cnehtum*): the search does not see these as one word.
- [ ] **cydan**: "cyðe Ine 53. I Eg 2. IV 6,1. 8,1" — the "I" is read as a manuscript siglum and "I Eg 2" is not linked. No clause "I Eg 2" has cyðe (Hu 2 has, but Hu 2 is cited separately). Check the print.
- [ ] **cyning**: "~ges … AGu Pro B2": the reviewer finds *cyninges* only in B2's inscription (AGu Insc), not in AGu Pro. Left as printed.
- [ ] **condonatio** "II Atr 6,1 Rb": no *condonatio* found in II Atr 6,1 or its notes (perhaps a Quadripartitus rubric not printed in the database). Editor's note added; check the print.
- [ ] **Cristendom** "EGu Pro 1": no *Cristendom* there (Liebermann cites it for the sense, paired with V Atr 34). Left as printed.
- [ ] **contramandare** Hn 59,1: the noun *contramandacionis* is marked with the verb. Left.
- [ ] **cwedan** "II Em Pro; 2": the reviewer thinks the ";" is a misprint for "Pro 2". Left as printed.
- [ ] **IV As 6,1** (cirice): Latin only; Liebermann's reason for citing it is unclear.
- [ ] Bosworth–Toller and DOE links for C (about 35 entries listed by Dad): need the LINDAT file and the DOE C headword list.

## In-copyright texts to hide before the public version

The site is still Anya's private research version. Before it gets its own address and is opened to search engines, hide the editions and translations still in copyright.

- [ ] **Rumble's Burghal Hidage** (added Dec 2026): in `oe-laws/BH_1.xml` … `BH_32.xml`, the bibls `rumble-a` (Version A), `rumble-b` (Version B) and `rumble` (translation), their `<ab>` texts and their `editorNote` footnotes; `BH_32` (Version B's appendix) is Rumble's only. A bibl with `type="withheld"` is already left out of the clause page's sources (law.html `sources()`), but the files themselves are public on GitHub: take the texts out of the public repository, not only off the page.
- [ ] Draw up the full list (other modern editions and translations in the clause files) and decide each.
