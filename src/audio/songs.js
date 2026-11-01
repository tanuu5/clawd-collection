// 曲のデータ（書き方は sequencer.js の先頭）。
// lounge：ガチャの画面のボサノバ（エレベーターの小さなスピーカーの曲、のつもり）。旋律の頭はシリーズの合言葉 C-A-D-E（ド・ラ・レ・ミ）。
// 8 小節でひと回り。最後の小節（Cmaj7）から頭（Cmaj9）へ自然につながる。

const CHORDS = {
  C: 'E4+G4+B4+D5', Am: 'C4+E4+G4+B4', Dm: 'F4+A4+C5+E5', G: 'F4+B4+D5+E5', A7: 'G4+C#5+E5', Dm7: 'F4+A4+C5', G7: 'F4+B4+D5', C7: 'E4+G4+B4',
};
// ボサノバのギターの刻み（16 分の 0・3・6・10・12）
const comp = (c) => `${c} . . ${c} . . ${c} . . . ${c} . ${c} . . .`;
const comp2 = (a, b) => `${a} . . ${a} . . ${a} . ${b} . . ${b} . ${b} . .`;

// work：ホームの作業用の lo-fi（Flow Desk の作業部屋のつもり）。頭の 4 音は C-A-D-E
const half = (c) => `${c} - - - - - - . ${c} - - - - - - .`;
const half2 = (a, b) => `${a} - - - - - - . ${b} - - - - - - .`;

export const SONGS = {
  work: {
    id: 'work', bpm: 84, gain: 0.68,
    tracks: {
      keys: { inst: 'keys', vol: 0.72, bars: [
        half('F4+A4+C5+E5'), half('E4+G4+B4+D5'), half('D4+F4+A4+C5'), half('C4+E4+G4+B4'),
        half('F4+A4+C5+E5'), half('E4+G4+B4+D5'), half2('D4+F4+A4+C5', 'D4+F4+G4+B4'), half('C4+E4+G4+B4'),
      ] },
      bass: { inst: 'bass', vol: 0.45, bars: [
        'F2 - - - . . . F2 . . C3 - . . . .',
        'E2 - - - . . . E2 . . B2 - . . . .',
        'D2 - - - . . . D2 . . A2 - . . . .',
        'C2 - - - . . . C2 . . G2 - . . . .',
        'F2 - - - . . . F2 . . C3 - . . . .',
        'E2 - - - . . . E2 . . B2 - . . . .',
        'D2 - - - . . . D2 G2 - - - . . . .',
        'C2 - - - . . . C2 . . G1 - . . . .',
      ] },
      melody: { inst: 'vibes', vol: 0.55, pan: -0.15, bars: [
        'C5 - - - . . A4 - D5 - E5 - - - - -',
        '. . . . . . . . . . . . . . . .',
        'A4 - - - C5 - - - D5 - - - . . . .',
        '. . . . . . . . G4 - - - . . . .',
        'E5 - - - D5 - C5 - A4 - - - . . . .',
        '. . . . . . . . . . . . . . . .',
        'D5 - - - B4 - - - G4 - - - . . . .',
        'C5 - - - - - - - . . . . . . . .',
      ] },
      drums: { inst: 'drums', vol: 0.6, bars: [
        { kick: 'x......x..x.....', snare: '....x.......x...', hat: 'o.x.o.x.o.x.o.x.' },
        { kick: 'x......x..x...o.', snare: '....x.......x..o', hat: 'o.x.o.x.o.x.oxx.' },
      ] },
    },
  },
  lounge: {
    id: 'lounge', bpm: 128, gain: 0.72,
    tracks: {
      keys: { inst: 'keys', vol: 0.75, bars: [
        comp(CHORDS.C), comp(CHORDS.Am), comp(CHORDS.Dm), comp(CHORDS.G),
        comp(CHORDS.C), comp(CHORDS.A7), comp2(CHORDS.Dm7, CHORDS.G7), comp(CHORDS.C7),
      ] },
      bass: { inst: 'bass', vol: 0.5, bars: [
        'C2 - - - - - G2 - G2 - - - - - C2 -',
        'A1 - - - - - E2 - E2 - - - - - A1 -',
        'D2 - - - - - A2 - A2 - - - - - D2 -',
        'G1 - - - - - D2 - D2 - - - - - G1 -',
        'C2 - - - - - G2 - G2 - - - - - C2 -',
        'A1 - - - - - E2 - E2 - - - - - A1 -',
        'D2 - - - - - A2 - G1 - - - - - D2 -',
        'C2 - - - - - G2 - C2 - - - - - G1 -',
      ] },
      melody: { inst: 'vibes', vol: 0.62, pan: 0.15, bars: [
        'C5 - - - . . A4 - D5 - E5 - - - - -',
        '. . . . D5 . C5 . B4 - - - - - . .',
        'A4 . C5 . F5 - - - E5 . D5 . C5 - - -',
        'B4 - - - - - - - D5 . . . G4 - - -',
        'C5 - - - . . A4 - D5 - E5 - G5 - - -',
        'E5 - - - C#5 - - - A4 - - - G4 - - -',
        'F4 . A4 . D5 - - - B4 . D5 . G5 - - -',
        'E5 - - - - - - - . . . . . . . .',
      ] },
      drums: { inst: 'drums', vol: 0.55, bars: [
        { hat: 'o.o.o.o.o.o.o.o.', rim: '...x..x...x.x...', kick: 'o.....o.o.......' },
        { hat: 'o.o.o.o.o.o.o.o.', rim: '...x..x...x..x..', kick: 'o.....o.o.......' },
      ] },
    },
  },
};
