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
- **26 harita**: yarış pistleri, bandolar, liman, kanyon, dağlar, gerçek ölçekli whoop evi ve Türkiye'den altı gerçek yer: İzmir Saat Kulesi, Efes, Galata Kulesi, Kapadokya, Pamukkale ve Sümela.
- **Harita tasarımcısı**: arazi, nesneler, parkurlar, ışık ve hava. Haritanı bağlantı ya da dosya olarak paylaş.
- **Yarış, freestyle, hayaletler, tekrarlar**, OSD düzenleyici, Türkçe ve İngilizce arayüz.

![26 harita](docs/img/maps.jpg)

![Drone dizmek ve ayarlamak](docs/img/workshop.jpg)

## Kumanda

| | |
| --- | --- |
| **Radyo** | USB ile joystick olarak bağla (EdgeTX, OpenTX ve çoğu giriş seviyesi kumanda), kalibrasyonu izle. Asıl kullanım budur. |
| **Gamepad** | Bir dakikalık ayardan sonra çalışır. |
| **Klavye** | Etrafa bakmak için. `W A S D` gaz ve yaw, oklar pitch ve roll, `Boşluk` arm, `R` sıfırla, `Esc` menü. Angle’da tuşu bırakınca gaz hover noktasına döner, Acro’da kumandadaki gibi bıraktığın yerde kalır. |
| **Telefon** | İki dokunmatik çubuk. |

Giriş gecikmesi en düşük Chromium tabanlı tarayıcılarda olur. Ayrı ekran kartı iyi olur; *düşük* ayar tümleşik kartlar içindir.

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
