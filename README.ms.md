<p align="center"><img src="apps/web/public/logo.svg" width="112" height="112" alt="Sharefeed"></p>

<h1 align="center">Sharefeed</h1>

<p align="center"><img src="https://img.shields.io/badge/rangkaian-Base%20Sepolia-ff2f00" alt="Rangkaian: Base Sepolia"> <img src="https://img.shields.io/badge/ujian-285%20vitest%20%C2%B7%2045%20forge-181818" alt="Ujian: 285 vitest, 45 forge"> <img src="https://img.shields.io/badge/lesen-MIT-181818" alt="Lesen: MIT"></p>

<p align="center"><b>Harga setara saham untuk token saham B20 di Base, dalam bentuk suapan yang kontrak anda sudah tahu baca.</b> · <i>Share-equivalent prices for B20 tokenized stocks on Base.</i><br>
<a href="https://sharefeed.sasateguh.com/ms/"><b>demo hidup</b></a> · <a href="https://youtu.be/2SVrwqV0M5M">▶︎ video, 90 s</a> · <a href="content/judge-pack.pdf">Pek juri (PDF Inggeris, 2 halaman)</a> · <a href="#cara-jalankan">Cara jalankan</a> · <a href="#ujian-dan-bukti">Ujian dan bukti</a> · <a href="#had">Had</a> · <a href="README.md">English</a><br>
Dibina di Malaysia oleh <a href="https://aimanmalib.com">Aiman Malib</a> · <a href="https://sasateguh.com">Sasa Teguh</a></p>

Pada 20 Nov 2026 multiplier SNDKc bertukar dari 1 ke 8 dan suapan Coinbase SNDK bergerak × 0.933, bukan × 0.125: suapan itu menilai satu token, jadi satu saham berharga jawapan ÷ 8.

Dibina untuk Stocks Maxxing Season di Base, trek Programmable Stock Markets.

<p align="center"><img src="evidence/shots/live-webkit-iphone13-ms.jpg" width="300" alt="Laman Sharefeed hidup dalam Bahasa Melayu pada iPhone 13 (WebKit), membaca SNDKc dari Base mainnet"> <img src="evidence/shots/live-webkit-iphone13-ms-dark.jpg" width="300" alt="Laman hidup yang sama dalam mod gelap pada iPhone 13 (WebKit): harga token SNDKc dibahagi multiplier"></p>

## Untuk juri, 2 minit

- **Tonton:** [video demo di YouTube, 90 s, bernarasi dan berkapsyen EN](https://youtu.be/2SVrwqV0M5M): laman hidup
  membaca Base mainnet, TWAP merentas pecahan SNDKc 1 → 8, dan `cast call` sebenar pada kontrak Base Sepolia.
- **Cuba:** [sharefeed.sasateguh.com/ms/](https://sharefeed.sasateguh.com/ms/): pilih token; setiap nombor dibaca dari Base
  mainnet dalam pelayar anda.
- **Semak di rantaian:** [ShareFeed SNDKc di Blockscout](https://base-sepolia.blockscout.com/address/0x83d4d839d3cba3d66c86ed38a18aca291e87be3a).
- **Jalankan ujian:** `pnpm install && pnpm test && (cd contracts && forge test)`.
- **Pasang SDK:** `npm i https://github.com/aimanmalib/sharefeed/releases/download/v0.1.0/sharefeed-sdk-0.1.0.tgz` (keluaran GitHub v0.1.0; tiada di npm), kemudian
  `import { toSharePrice, readToken } from "@sharefeed/sdk"`.
- **Apa yang baharu:** `Ravenium22/erc8056-toolkit` dan `lopeselio/base-stocks` memberi antara muka ERC-8056, peraturan
  perubahan menunggu dan senarai suapan. Sharefeed menambah jawapan terukur bahawa suapan Coinbase menilai satu token,
  AggregatorV3 sedia pasang yang membahagi dengan multiplier semasa, pengawal untuk jam sebelum perubahan berjadual,
  dan TWAP yang selanjar merentas pecahan saham.
- **Untuk ejen:** [fail skill Bankr baca-sahaja](content/bankr/sharefeed/SKILL.md), ditawarkan kepada katalog skill Bankr dalam
  [pull request #923](https://github.com/BankrBot/skills/pull/923) (terbuka).

### Bagaimana entri ini memenuhi tiga kriteria penilaian

**Traction, 50 % (penggunaan sebenar, disahkan di rantaian).** Pada 12 Dis 2026, blok Base Sepolia 70,698,622, **0** dompet
di luar projek telah memanggil `checkpoint()` pada tiga kontrak ShareTwap. Setiap panggilan setakat ini datang dari dompet
projek sendiri (disenarai dalam `config/sharefeed.json` di bawah `sepoliaDemo.projectWallets`); itu kerja projek dan tidak
dikira. Tiada siapa dibayar, diberi ganjaran atau diminta memanggil. Sesiapa boleh mengulang kiraan dengan
`python3 scripts/chain/count-outside-callers.py`; hasilnya disimpan dalam
[evidence/traction-base-sepolia.json](evidence/traction-base-sepolia.json), dan laman hidup memaparkan pembilang yang sama.
Dikira semula selepas borang dihantar, pada blok 70,867,928 (12 Dis 2026 17:10 UTC): masih **0** pemanggil luar
([evidence/traction-base-sepolia-after-submit.json](evidence/traction-base-sepolia-after-submit.json)).
Sharefeed ialah infrastruktur tanpa token dan tanpa yuran, jadi tiada volum dan tiada pemegang untuk dilaporkan.

**Product, 25 % (kegunaan, kreativiti, pelaksanaan).** Satu fakta terukur menggerakkan produk ini: suapan saham Coinbase di
Base menilai satu token, bukan satu saham. Sharefeed menjadikannya suapan AggregatorV3 sedia pasang, pengawal untuk jam
sebelum perubahan multiplier berjadual, dan TWAP yang selanjar merentas pecahan saham. Sebelas kontrak di Base Sepolia
disahkan di Sourcify, liputan baris kontrak 100 %, dan laman diuji pada WebKit iPhone 13 dalam Bahasa Inggeris dan Melayu.

**Build in public, 25 % (pos kemajuan bertarikh dan pertumbuhan komuniti).** Pos bertarikh disenarai di bawah
[Build in public](#build-in-public), dan setiap langkah binaan direkod bertarikh dalam [docs/BUILD-LOG.md](docs/BUILD-LOG.md).

## Masalah

Token B20 Coinbase di Base ialah saham bertoken yang mengikut ERC-8056. Bakinya dikira dalam token, dan multiplier
(`uiMultiplier()`, 18 perpuluhan) menyatakan berapa saham yang diwakili satu token. Multiplier bermula pada 1 dan berubah
bila penerbit menyalurkan dividen atau pecahan saham. SNDKc kini 8; NVDAc, JNJc dan PMc sedikit melebihi 1 selepas dividen.

Kontrak yang menganggap harga token sebagai harga saham akan tersasar sebanyak multiplier itu, dan selepas pecahan
saham ia tersasar 8 kali sekelip mata. Purata harga mengikut masa (TWAP) juga rosak kerana mencampurkan harga dalam
unit saham lama dan baharu. Perubahan berjadual pula berkuat kuasa ikut masa sahaja: pada SNDKc, blok pertama pada
`effectiveAt` membaca multiplier baharu tanpa sebarang log, jadi kontrak yang menunggu acara tidak akan nampak.

## Apa Sharefeed buat

- **`ShareFeed` (Solidity):** satu kontrak setiap token. `latestRoundData()` = `jawapan × 1e18 / uiMultiplier` (bundar ke
  bawah) dalam antara muka `AggregatorV3Interface` Chainlink, jadi integrasi sedia ada hanya menukar alamat suapan.
  Harga basi, harga ≤ 0 dan multiplier sifar = revert bernama. `pendingAction()` memberitahu perubahan berjadual;
  `assertNoActionWithin(window)` membolehkan protokol menolak kedudukan baharu sebelum perubahan.
- **`ShareTwap` (Solidity):** mengumpul harga TOKEN mengikut masa dan menukar dengan multiplier semasa, jadi tetingkap
  yang merentas perubahan 1 → 8 memberi purata terlaras dalam unit saham semasa.
- **`@sharefeed/sdk` (TypeScript, viem):** peraturan dan pembundaran yang sama di luar rantaian, diuji dengan fail vektor
  yang sama dengan kontrak (`evidence/vectors.json`).

Laman demo membaca Base mainnet terus dari pelayar anda (baca sahaja) dan kontrak Sharefeed di Base Sepolia. Pelawat boleh
memanggil `checkpoint()` dari dompet sendiri jika mahu; tiada relayer dan tiada ganjaran.

Bukti suapan per token, blok dan transaksi: [nota kajian](docs/RESEARCH.md) (Inggeris) dan
[ADR 0002](docs/decisions/0002-feed-is-per-token.md). Alamat kontrak Sepolia: [deployments/base-sepolia.json](deployments/base-sepolia.json)
dan jadual dalam [README Inggeris](README.md#live-contracts-base-sepolia-chain-84532).

## Cara jalankan

Perlu Node 22, pnpm dan Foundry.

```sh
git clone --recurse-submodules https://github.com/aimanmalib/sharefeed.git && cd sharefeed
pnpm install
pnpm test                          # vitest
(cd contracts && forge test)       # Solidity
pnpm --filter @sharefeed/web dev   # laman demo di http://localhost:5173
```

Semua nilai yang boleh berubah ada dalam `config/`, termasuk setiap baris teks laman (`config/i18n/ms.json`).

## Build in public

Pos dari akaun X pemilik, disalin dari log pengeposan oleh `scripts/hantar/copy-bip-urls.py` ke dalam
[evidence/build-in-public.json](evidence/build-in-public.json):

- 10 Dis 2026: [demo awam hidup, enam kontrak Sharefeed disahkan di Base Sepolia](https://x.com/aimanmalib_/status/2130890681745105206)
- 11 Dis 2026: [SNDKc membaca 8, jadi satu token memegang 8 saham; Sharefeed memberi harga satu saham](https://x.com/aimanmalib_/status/2131366255726837800)
- 11 Dis 2026, pos hantar pertama bersama video demo tanpa bunyi (83.6 s): [suapan Coinbase membaca 709.22 bagi SNDKc selepas perubahan ke 8, bukan sekitar 95](https://x.com/aimanmalib_/status/2131396605228282008)
- 12 Dis 2026: [pasaran pinjaman yang membaca suapan SNDKc sebagai harga saham akan tersasar 8x; Sharefeed membahagi dengan multiplier semasa dan ada semakan `pendingAction()`](https://x.com/aimanmalib_/status/2131630473684349191)
- 12 Dis 2026, pos hantar bersama video demo bernarasi (90.1 s): [suapan Coinbase SNDK memberi harga satu token; sejak 20 Nov satu token SNDKc mewakili 8 saham, dan Sharefeed memberi harga sesaham](https://x.com/aimanmalib_/status/2131698618382119074)

Dihantar pada 12 Dis 2026 jam 17:06 UTC melalui borang rasmi, trek Programmable Stock Markets, deployment Base
Sepolia Testnet ([evidence/submission.json](evidence/submission.json)).

## Ujian dan bukti

Larian gerbang terkini di Depot CI (larian `tsbfd5x3kr`): vitest 285 ujian dalam 29 fail, semua lulus; forge 45 ujian dalam
6 suite, semua lulus; liputan baris `contracts/src` 100 %; Playwright 12 lulus (WebKit iPhone 13, WebKit 320 px, Chromium 1440).
Fail video demo juga disimpan dalam repo: [evidence/video/sharefeed-demo.mp4](evidence/video/sharefeed-demo.mp4).

## Had

- Testnet sahaja; Base mainnet hanya dibaca. Token dan suapan Sepolia ialah tiruan yang dikemas kini dompet cermin
  projek (kerja projek, tidak dikira penggunaan).
- `getRoundData()` untuk pusingan lama revert. `ShareTwap` tiada keeper. Belum diaudit. Tiada dagangan atau pemindahan token.
- Tidak rasmi: projek bebas tanpa kaitan dengan Base, Coinbase, Bankr atau mana-mana penerbit.

## Lesen

MIT. Lihat [LICENSE](LICENSE) dan [NOTICE](NOTICE).
