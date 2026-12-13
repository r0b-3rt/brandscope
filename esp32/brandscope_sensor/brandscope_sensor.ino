/*
 * BrandScope – senzorul de trafic al unui stand (ESP32).
 *
 * Ce face:
 *   1. Scanează Bluetooth (BLE) continuu, câte 5 secunde.
 *   2. Ține minte telefoanele UNICE văzute în minutul curent (doar pe placă; adresele nu pleacă nicăieri).
 *   3. La fiecare minut nou, pune în coadă {minutul, câte telefoane unice} și trimite coada la server:
 *        POST <SERVER>/api/sensors/<STAND_ID>/counts
 *        X-Sensor-Key: <SENSOR_KEY>
 *        {"counts":[{"minute":"2026-12-13T19:05:00Z","count":12}]}
 *   4. Dacă internetul pică, minutele rămân în coadă (până la 120) și pleacă la reconectare.
 *      Serverul ignoră minutele trimise de două ori, deci retrimiterea e sigură.
 *
 * Ce completezi mai jos: WIFI_SSID, WIFI_PASS, STAND_ID, SENSOR_KEY (de la adminul festivalului:
 * POST /api/festival/stands sau POST /api/festival/stands/:id/sensor-key).
 *
 * Placa: ESP32 (Arduino core 3.x). Dacă rămâne fără memorie (BLE + HTTPS sunt mari), în Arduino IDE alege
 * Tools → Partition Scheme → „Huge APP (3MB No OTA)”.
 */

#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <BLEDevice.h>
#include <BLEScan.h>
#include <BLEAdvertisedDevice.h>
#include <set>
#include <string>
#include <time.h>

// ---------------- DE COMPLETAT ----------------
const char* WIFI_SSID  = "numele-hotspotului";
const char* WIFI_PASS  = "parola-hotspotului";
const char* SERVER     = "https://miraculous-intuition-production-accb31b6.up.railway.app";
const char* STAND_ID   = "6b1d68bc20b897f51af62b76";   // standul demo „Cartofiseria”
const char* SENSOR_KEY = "senzor-cartofiseria-demo";   // cheia standului demo
// ----------------------------------------------

const int PRAG_RSSI       = -65;  // cât de aproape (mai mare = mai aproape). -60 ≈ 1–3 m, -70 ≈ 3–8 m
const int DURATA_SCANARE  = 5;    // secunde
const int MAX_COADA       = 120;  // minute ținute cât nu e internet (cât acceptă serverul într-o cerere)
const int MAX_TELEFOANE   = 600;  // limită de memorie pentru un minut

BLEScan* scanner;
std::set<std::string> vazuteMinutulAsta;   // adresele BLE ale minutului curent (rămân doar aici)
time_t minutCurent = 0;

struct Minut { time_t start; int count; };
Minut coada[MAX_COADA];
int nrInCoada = 0;

// ---------- ora exactă (serverul vrea minutul în UTC) ----------
void sincronizeazaOra() {
  configTime(0, 0, "pool.ntp.org", "time.google.com");
  Serial.print("Sincronizez ora");
  while (time(nullptr) < 1700000000) { delay(500); Serial.print("."); }
  Serial.println(" ok");
}

time_t inceputMinut(time_t t) { return t - (t % 60); }

String isoUtc(time_t t) {
  struct tm tm;
  gmtime_r(&t, &tm);
  char buf[25];
  strftime(buf, sizeof(buf), "%Y-%m-%dT%H:%M:%SZ", &tm);
  return String(buf);
}

// ---------- WiFi ----------
void conecteazaWiFi() {
  if (WiFi.status() == WL_CONNECTED) return;
  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  WiFi.disconnect();                       // pornim curat, altfel o încercare veche rămâne „agățată”
  delay(100);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  Serial.printf("Conectare WiFi la \"%s\"", WIFI_SSID);
  for (int i = 0; i < 40 && WiFi.status() != WL_CONNECTED; i++) { delay(500); Serial.print("."); }
  if (WiFi.status() == WL_CONNECTED) Serial.printf(" ok (semnal %d dBm)\n", WiFi.RSSI());
  else Serial.printf(" nereușit, cod %d (1 = rețeaua nu se vede: verifică numele și 2,4 GHz; 4/6 = parolă greșită)\n", WiFi.status());
}

// ---------- coada de minute ----------
void adaugaInCoada(time_t start, int count) {
  if (nrInCoada == MAX_COADA) {            // plin: renunțăm la cel mai vechi minut
    for (int i = 1; i < MAX_COADA; i++) coada[i - 1] = coada[i];
    nrInCoada--;
  }
  coada[nrInCoada++] = { start, count };
}

// Trimite tot ce e în coadă într-o singură cerere. Golește coada doar dacă serverul a răspuns 200.
void trimiteCoada() {
  if (nrInCoada == 0) return;
  conecteazaWiFi();
  if (WiFi.status() != WL_CONNECTED) return;

  String body = "{\"counts\":[";
  for (int i = 0; i < nrInCoada; i++) {
    if (i) body += ",";
    body += "{\"minute\":\"" + isoUtc(coada[i].start) + "\",\"count\":" + String(coada[i].count) + "}";
  }
  body += "]}";

  WiFiClientSecure client;
  client.setInsecure();                    // pentru hackathon; în producție: client.setCACert(...)
  HTTPClient http;
  http.begin(client, String(SERVER) + "/api/sensors/" + STAND_ID + "/counts");
  http.addHeader("Content-Type", "application/json");
  http.addHeader("X-Sensor-Key", SENSOR_KEY);
  http.setTimeout(10000);
  int status = http.POST(body);
  String raspuns = http.getString();
  http.end();

  Serial.printf("Trimis %d minute → HTTP %d %s\n", nrInCoada, status, raspuns.c_str());
  if (status == 200) nrInCoada = 0;        // salvate (sau deja existente)
  else if (status == 401) Serial.printf("!! Serverul nu recunoaște standul %s cu cheia din cod (verifică STAND_ID și SENSOR_KEY)\n", STAND_ID);
  else if (status == 400) nrInCoada = 0;   // date refuzate (ex. ora greșită): nu le retrimitem la nesfârșit
}

// ---------- BLE ----------
void scaneaza() {
  BLEScanResults* rezultate = scanner->start(DURATA_SCANARE, false);
  int apropiate = 0;
  for (int i = 0; i < rezultate->getCount(); i++) {
    BLEAdvertisedDevice d = rezultate->getDevice(i);
    if (d.getRSSI() < PRAG_RSSI) continue;
    apropiate++;
    if ((int)vazuteMinutulAsta.size() < MAX_TELEFOANE) vazuteMinutulAsta.insert(d.getAddress().toString().c_str());
  }
  scanner->clearResults();
  Serial.printf("Scanare: %d aproape acum, %d unice în minutul ăsta\n", apropiate, (int)vazuteMinutulAsta.size());
}

void setup() {
  Serial.begin(115200);
  conecteazaWiFi();
  sincronizeazaOra();

  BLEDevice::init("BrandScope");
  scanner = BLEDevice::getScan();
  scanner->setActiveScan(false);           // doar ascultă, nu întreabă telefoanele nimic
  // WiFi și Bluetooth folosesc aceeași antenă: Bluetooth ascultă doar jumătate din timp,
  // ca WiFi-ul să rămână conectat la hotspot (la 99% conexiunea cade).
  scanner->setInterval(160);
  scanner->setWindow(80);

  minutCurent = inceputMinut(time(nullptr));
  Serial.println("BrandScope senzor pornit.");
}

void loop() {
  scaneaza();

  time_t acum = inceputMinut(time(nullptr));
  if (acum != minutCurent) {
    // minutul s-a încheiat: îl punem în coadă și trimitem
    adaugaInCoada(minutCurent, vazuteMinutulAsta.size());
    Serial.printf("== Minut %s: %d telefoane unice ==\n", isoUtc(minutCurent).c_str(), (int)vazuteMinutulAsta.size());
    vazuteMinutulAsta.clear();
    minutCurent = acum;
    trimiteCoada();
  }
}
