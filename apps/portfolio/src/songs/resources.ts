type SongLink = { label: string; href: string; media?: boolean };
type Resources = {
  // A direct route to the words for arrangements printed with entry cues.
  lyrics?: string;
  lyricScore?: string;
  bells?: string;
  links: SongLink[];
};

const ug = "https://tabs.ultimate-guitar.com/tab/";
const chart = (path: string, version: number): SongLink => ({
  label: `Ultimate Guitar · Chords v${version}`, href: ug + path,
});

// Use the music library's permanent asset links, not its temporary CDN redirects.
function churchMusic(slug: string, book: "childrens-songbook" | "hymns", score: string,
  vocal: string, accompaniment: string, video?: string): SongLink[] {
  const root = "https://binary-lookup.churchofjesuschrist.org/v1/assets/";
  const audio = slug === "the-first-noel" ? "M4A" : "MP3";
  return [
    { label: book === "hymns" ? "Hymn text" : "Children’s Songbook · Lyrics",
      href: `https://www.churchofjesuschrist.org/study/manual/${book}/${slug}?lang=eng` },
    { label: "Church score · PDF", href: root + score + "/default/mobile_optimized.pdf" },
    { label: `With voices · ${audio}`, href: root + vocal, media: true },
    { label: `Accompaniment · ${audio}`, href: root + accompaniment, media: true },
    { label: "Church arrangement · MIDI", href: root + score + "/default/default.midi" },
    ...(video ? [{ label: "Sing-along video · MP4", href: root + video + "/1080/default.mp4", media: true }] : []),
  ];
}

const believe = chart("josh-groban/believe-chords-1184290", 1);
const christmas = chart("jim-reeves/christmas-chords-2880158", 1);
const silver = chart("misc-christmas/silver-bells-chords-617519", 1);
const bells = churchMusic("christmas-bells", "childrens-songbook",
  "1647df10481cc1343f1105cab3bc1385050b76dd",
  "46ff12de0ee3621f91e2f86ae6f161aa6d48e574/191999/default.mp3",
  "e4dfb47b97b9a12dc14e800ff5d48ebbe7dfbbaa/192000/default.mp3",
  "d00fb5eb0ae23b8399fcb2cc359067cceb77f368");
const joseph = churchMusic("when-joseph-went-to-bethlehem", "childrens-songbook",
  "b8ffd1f2e8dc0a90cd510c66e914c1d77ba01e42",
  "7eb799c6787468fd9e065684d168370e26bea8ec/128000/default",
  "ba819d14211ff6300e9592537622faa20265157f/128000/default");
const mary = churchMusic("marys-lullaby", "childrens-songbook",
  "a13f465ec7d5d573c730476e9e3ac1e340357e86",
  "b806d8e0aef4fddf07962912b4b4ac4c4a21c877/192000/default.mp3",
  "d522ed989fbc7e567180f0839dd75f7319de24a1/192000/default.mp3",
  "9572be5852ee11ec81e4eeeeac1e6f4d5e8783c8");

// The first two Church resources are the accessible text and the original
// score, which includes the chord changes above the sung words.
function songbookLyrics([text, score]: SongLink[]) {
  return { lyrics: text.href, lyricScore: score.href };
}

export const resources: Partial<Record<string, Resources>> = {
  "angels-we-have-heard-on-high": {
    links: [
      chart("misc-christmas/angels-we-have-heard-on-high-chords-440632", 1),
      ...churchMusic("angels-we-have-heard-on-high", "hymns",
        "3dcf7d968a016334f71906d0c8fdbb3989c81e2c",
        "7e1054cb775694d24026b2e560018ce2089c8ea3/192000/default",
        "91bac5073c0d5024c22f3f85e3ec633e363acd89/192000/default"),
    ],
  },
  believe: {
    lyrics: "https://www.karafun.com/karaoke/josh-groban/believe/#:~:text=Lyrics",
    links: [believe, { label: "Musicnotes · Vocal score in E", href: "https://www.musicnotes.com/sheetmusic/josh-groban/believe/MN0047961" }],
  },
  "c-h-r-i-s-t-m-a-s": {
    lyrics: "https://www.karafun.com/karaoke/jim-reeves/c-h-r-i-s-t-m-a-s/#:~:text=Lyrics",
    links: [christmas, { label: "Jim Reeves · Apple Music", href: "https://music.apple.com/us/album/c-h-r-i-s-t-m-a-s/1491360028?i=1491360118", media: true }],
  },
  "christmas-bells": {
    ...songbookLyrics(bells), bells: "/songbook/christmas-bells-handbells.html",
    links: [chart("misc-christmas/christmas-bells-chords-5060461", 1), ...bells],
  },
  "going-home": {
    links: [
      { label: "Video score in G · Ricky Valadez · PDF", href: "https://www.rickyvaladez.com/api/download/going-home" },
      { label: "Piano and guitar in G · MP3", href: "/songbook/going-home/going-home.mp3", media: true },
      { label: "Piano melody only in G · MP3", href: "/songbook/going-home/going-home-melody.mp3", media: true },
      { label: "Guitar backing only in G · MP3", href: "/songbook/going-home/going-home-guitar.mp3", media: true },
      { label: "Melody and guitar tracks · MIDI", href: "/songbook/going-home/going-home.mid" },
      { label: "Vocal score in G · MusicXML", href: "/songbook/going-home/going-home.musicxml" },
      { label: "Set8 · Chords and alternate keys · PDF", href: "/songbook/going-home/set8-chords.pdf" },
      { label: "Fisher’s 1922 score in C · PDF", href: "https://urresearch.rochester.edu/fileDownloadForInstitutionalItem.action?itemFileId=62409&itemId=18412" },
      { label: "Largo in G · Violin and piano play-along", href: "https://echomere.org/pieces/new-world-largo/violin", media: true },
      { label: "Libera in E♭ · Live in Leiden", href: "https://www.youtube.com/watch?v=TvThHk-wMRk", media: true },
      { label: "New World Symphony · Largo", href: "https://www.youtube.com/watch?v=ASlch7R1Zvo", media: true },
      { label: "The story of Goin’ Home", href: "https://americanmusicpreservation.com/GoinHome.htm" },
    ],
  },
  "marys-lullaby": { ...songbookLyrics(mary), links: mary },
  "silver-bells": {
    lyrics: "https://www.karafun.com/karaoke/perry-como/silver-bells/#:~:text=Lyrics",
    bells: "/songbook/silver-bells-handbells.html",
    links: [silver, { label: "Musicnotes · Lead sheet in B♭", href: "https://www.musicnotes.com/sheetmusic/jay-livingston/silver-bells/MN0040142" }],
  },
  "the-first-noel": {
    links: [
      chart("misc-christmas/the-first-noel-chords-1446961", 5),
      ...churchMusic("the-first-noel", "hymns",
        "b58f6403cefd7b2dbeead506b72bffac7909e7bf",
        "cc44376291bc7f1ee5f167f7a66c64c2b80f0691/128000/default",
        "dadac4012767e0e449d7fb8e236b09c698b3270f/128000/default"),
    ],
  },
  "when-joseph-went-to-bethlehem": {
    ...songbookLyrics(joseph),
    links: [
      chart("misc-christmas/when-joseph-went-to-bethlehem-chords-3969271", 1),
      chart("misc-christmas/when-joseph-went-to-bethlehem-chords-3976999", 2),
      ...joseph,
    ],
  },
};
