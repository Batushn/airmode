<h1 align="center">AIRMODE</h1>

<p align="center">
Tarayıcıda çalışan, açık kaynaklı, acro odaklı FPV drone simülatörü.<br>
Fizik Rust ve WebAssembly, görüntü WebGL2. Kurulum yok, hesap yok.
</p>

<p align="center">
<a href="https://batushn.github.io/airmode/"><b>Hemen uç</b></a> ·
<a href="README.md">English</a> ·
<a href="docs/PHYSICS.md">Fizik ne kadar gerçek?</a>
</p>

![AIRMODE](docs/img/hero.jpg)

<table>
<tr>
<td width="50%"><img src="docs/img/gap-loop.gif" alt="Deniz kemerinin içinden power loop, Fener Burnu" width="100%"><br><sub>Deniz kemerinin içinden power loop, Fener Burnu</sub></td>
<td width="50%"><img src="docs/img/canyon-dive.gif" alt="Gökdelenlerin arasına dalış, Çatılar" width="100%"><br><sub>Gökdelenlerin arasına dalış, Çatılar</sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/img/power-loop.gif" alt="Halkanın içinden power loop, Demir Köprü" width="100%"><br><sub>Halkanın içinden power loop, Demir Köprü</sub></td>
<td width="50%"><img src="docs/img/race.gif" alt="Rakiplerle yarış, Gece Pisti" width="100%"><br><sub>Rakiplerle yarış, Gece Pisti</sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/img/slowmo-spin.gif" alt="Ağır çekim tekrar, istediğin kameradan" width="100%"><br><sub>Ağır çekim tekrar, istediğin kameradan</sub></td>
<td width="50%"><img src="docs/img/workshop.gif" alt="Atölyede kendi droneunu kur" width="100%"><br><sub>Atölyede kendi droneunu kur</sub></td>
</tr>
</table>

## Nedir

AIRMODE antrenman için yapıldı. İçindeki drone; itki standı ölçümleriyle karşılaştırılmış motor, pervane, batarya ve gövde modelinden oluşur ve
Betaflight kontrol döngüsünün bir uyarlamasıyla uçar. Yani rate, PID ve filtre ayarların burada da masadaki gibi davranır. Gerçek dronunun `diff`
çıktısını yapıştır, kumandanı USB ile tak ve geçen hafta sonu düştüğün hareketi çalış.

- **Fizik**: 8 kHz döngü, kanat elemanı pervane modeli, propwash, vorteks halkası, yer etkisi, pil çökmesi, motor ısısı, pervane hasarı. Her model,
  kaynağı ve ölçümden saptığı yerler [docs/PHYSICS.md](docs/PHYSICS.md) içinde yazar.
- **Uçuş kontrolcüsü**: Betaflight 2026.12 rate, PID, feedforward, I-term relax, dinamik notch, RPM filtresi, TPA, airmode, turtle, launch control,
  failsafe, angle, horizon, irtifa ve konum tutma. Özgün C koduyla değer değer karşılaştırıldı.
- **Atölye**: gövde, motor, pervane, batarya, ESC, kamera ve anten seçerek kendi dronunu diz. Ağırlık, atalet, itki, havada kalma süresi ve parça uyumu
  hesaplanır, uydurulmaz. 27 gramlık whoop'tan 10 inç taşıyıcıya 14 hazır drone.
- **Ayar**: bir tuner'ın beklediği her değer, uçarken canlı; basamak yanıtı tezgâhı, CLI içe ve dışa aktarma, spektrumlu ve öneri veren blackbox görüntüleyici.
- **Eğitim**: ilk hover'dan matty flip'e uzanan müfredat, çubukları gösteren hayalet, neyi yanlış yaptığını söyleyen geri bildirim.
- **29 harita**: yarış pistleri, bandolar, liman, kanyon, dağlar, gerçek ölçekli whoop evi, Türkiye'den altı gerçek yer (İzmir Saat Kulesi, Efes, Galata Kulesi, Kapadokya, Pamukkale ve Sümela) ve Avrupa'dan üç yer daha: Strazburg, Lizbon ve Cascais.
- **Çevrimiçi**: bir oda aç, linki gönder ya da herkese açık listede göster; 8 pilota kadar yarışın veya serbest uçun, kendi haritanda da olur.
  Hesap ve oyun sunucusu yok, tarayıcılar birbirine doğrudan bağlanır.
- **Harita tasarımcısı**: arazi, nesneler, parkurlar, ışık ve hava. Haritanı bağlantı ya da dosya olarak paylaş.
- **Yarış, freestyle, hayaletler, tekrarlar**, OSD düzenleyici, 12 dilde arayüz: Türkçe, İngilizce, Almanca, İspanyolca, Fransızca, İtalyanca, Lehçe, Portekizce, Rusça, Japonca, Korece ve Çince.

![29 harita](docs/img/maps.jpg)

![Drone dizmek ve ayarlamak](docs/img/workshop.jpg)

## Kumanda

| | |
| --- | --- |
| **Radyo** | USB ile joystick olarak bağla (EdgeTX, OpenTX ve çoğu giriş seviyesi kumanda), kalibrasyonu izle. Asıl kullanım budur. |
| **Gamepad** | Bir dakikalık ayardan sonra çalışır. |
| **Klavye** | Etrafa bakmak için. `W A S D` gaz ve yaw, oklar pitch ve roll, `Boşluk` arm, `R` sıfırla, `Esc` menü. Angle’da tuşu bırakınca gaz hover noktasına döner, Acro’da kumandadaki gibi bıraktığın yerde kalır. |
| **Telefon** | İki dokunmatik çubuk. Yan tutunca uçuş tüm ekranı kaplar (Android); iPhone'da bunun için AIRMODE'u ana ekrana ekle. |

Giriş gecikmesi en düşük Chromium tabanlı tarayıcılarda olur. Ayrı ekran kartı iyi olur; *düşük* ayar tümleşik kartlar içindir.

### Zayıf makinelerde kare hızı

- **FSR 1.** Çözünürlük %100'ün altındaysa sahne, efektler ve gözlük görüntüsü küçük çizilir ve AMD'nin FSR 1'iyle büyütülür (kenara
  duyarlı büyütme, ardından keskinleştirme). Ayarlar, Grafik, *Büyütme* düz germeye geri alır.
- **Otomatik çözünürlük** hedef kare hızı tutmayınca bu boyutu bir saniye içinde düşürür. Sekiz saniye 20 fps'in altında kalınca hazır
  ayar bir kademe iner, oyun bunu söyler.
- **Telefon ve tabletler** tanınır ve kendi hazır ayarlarını alır: en fazla 1 ila 2,8 milyon piksel, bunların %60-80'i çizilir, MSAA yok,
  en fazla 60 fps, menülerde 30. Uçarken ekran kapanmaz.
- **Ekran kartı sürücüsü çökerse** sayfa bir kademe düşük ayarla yeniden açılır. Tarayıcı ekran kartını engellediyse açılış ekranı nedenini
  anlatır, en düşük ayarlarla *güvenli mod* (`?safe=1`) ve hata bildirimi için kopyalanacak bir metin sunar.

- **Düzgün kareler.** Göz uyumu görüntüyü ekran kartını bekletmeden ölçer, görüşte hiçbir şeyi olmayan çizimler three.js onları
  hazırlamadan atlanır. Görüntü aynı kalır, yoğun ekran kartında geç kalan kare azalır, haritalar daha hızlı yüklenir.

DLSS tarayıcıda çalışamaz: NVIDIA'nın sürücü kütüphanesi gerekir, hiçbir web sayfası ona erişemez.

## Başkalarıyla uçmak

Menüdeki *Çevrimiçi* açık odaları gösterir, kendi odanı da oradan açarsın. Haritayı oda sahibi seçip başlatır, herkes kendi tarayıcısında uçar; yani
stickler tek başına uçarken nasılsa öyledir. Bilmekte fayda var:

- Oda, oda sahibinin tarayıcısında yaşar. O çıkınca kapanır; interneti en iyi olan kurarsa iyi olur.
- Tarayıcılar doğrudan konuşur. Oda sahibi ve odadaki pilotlar, her eşler arası oyunda olduğu gibi birbirinin IP adresini görebilir. Odayı bunu
  bilerek aç ya da katıl.
- Birbirini bulma işi herkese açık Nostr aracıları üzerinden olur. Adresler şifreli gider. Listedeki bir odanın adı, haritası ve kodu herkese görünür.
- Trafiğin kendisi için aracı yok, bu yüzden bazı mobil ve iş yeri ağları birbirine bağlanamaz. Odayı başkasının kurması çoğu zaman çözer.
- Drone'lar birbirine çarpmaz, süreler her tarayıcının bildirdiği gibi kabul edilir.

## Anonim istatistikler

batushn.github.io'daki site, neyin iyileştirileceğini görmek için oyunun nasıl kullanıldığını sayar: hangi harita ve modların ne kadar uçulduğu,
kazalar ve yarış süreleri, ekran kartının adıyla birlikte kare hızı ve grafik ayarları, bağlanan kumandalar, haritaların ne kadar sürede yüklendiği
ve çıkan hatalar. Pilot adın, oda kodları, kendi haritaların ve drone’ların, seni tekrar tanımak için tarayıcıda saklanan hiçbir şey gönderilmez.
Sunucu ([Aptabase](https://aptabase.com), proje tarafından çalıştırılır) isteğin geldiği ülkeyi okur, IP adresini saklamaz.

*Ayarlar, Veri* bölümünden kapatabilirsin. Tarayıcı Global Privacy Control veya Do Not Track gönderiyorsa kendiliğinden kapalıdır. Kendi
derlediğin sürümler hiçbir şey göndermez: sunucu yalnızca yayın iş akışında tanımlı (`STATS_HOST` ve `STATS_KEY` secret'ları). Kodu
[src/game/stats.ts](src/game/stats.ts) içinde.

Hata mı buldun, fikrin mi var? Ana ekrandaki ve duraklatma menüsündeki *Geri bildirim* butonu hesap gerektirmeden gönderir, teknik bilgileri
göndermeden önce gösterir. Cevap almak istersen dolu bir [GitHub kaydı](https://github.com/Batushn/airmode/issues/new/choose) açar.

## Kendin derle

Node 22 veya üstü ve `wasm32-unknown-unknown` hedefli Rust gerekir.

```
npm ci
npm run gen
npm run sim
npm run dev
```

## Bilmen gereken sınırlar

Simülatör bir modeldir, gerçek dronunla birebir aynı olduğunu iddia etmez. Yayımlanmış itki standı tablolarındaki 104 satıra göre etkin hata (RMS)
devirde %3,4, akımda %8,7, itkide %7,2; en kötü itki satırı %24 sapıyor. Frame esnemez, pervane akıntısı duvarları bilmez, whoop'lar kısmi gazda
gerçekten biraz daha uzun uçar. Ayrıntılar [docs/PHYSICS.md](docs/PHYSICS.md) içinde. Yanlış hissettiren bir şey olursa blackbox kaydıyla bildir, en
faydalı hata raporu odur.

## Lisans ve emeği geçenler

Kod: [GPL-3.0-or-later](LICENSE). Uçuş kontrolcüsü [Betaflight](https://github.com/betaflight/betaflight) projesinden ve katkı verenlerinden türetildi.
Dokular, gökyüzleri ve taranmış modeller [Poly Haven](https://polyhaven.com) CC0 varlıklarıdır, liste [docs/ASSETS.md](docs/ASSETS.md) içinde.
AIRMODE'un Betaflight ya da herhangi bir üreticiyle bağı yoktur. Oyundaki markalar uydurmadır.
