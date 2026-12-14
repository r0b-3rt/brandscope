/*
 * BrandScope - ESP32 Traffic Sensor
 * Optimized memory version
 *
 * Trimite o dată pe minut câte telefoane unice a văzut, la:
 *   POST https://<HOST>/api/sensors/<STAND_ID>/counts   cu antetul X-Sensor-Key
 * Bibliotecă necesară: NimBLE-Arduino (h2zero), 2.x.
 */

#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <NimBLEDevice.h>
#include <time.h>
#include <string.h>

// ---------- CONFIGURARE ----------

const char* WIFI_SSID = "numele-hotspotului";
const char* WIFI_PASS = "parola-hotspotului";

// Doar numele serverului: FĂRĂ „https://” și fără „/” la final.
// (Railway alege aplicația după antetul Host; cu „https://” în el răspunde 404.)
const char* HOST       = "miraculous-intuition-production-accb31b6.up.railway.app";
const char* STAND_ID   = "6b1d68bc20b897f51af62b76";
const char* SENSOR_KEY = "senzor-cartofiseria-demo";

// ---------- SETARI ----------

const int PRAG_RSSI = -65;
const int DURATA_SCANARE = 5000;
const int MAX_COADA = 120;
const int MAX_TELEFOANE = 200;

NimBLEScan* scanner;

// Adrese BLE: doar 6 bytes pentru fiecare dispozitiv
uint8_t dispozitive[MAX_TELEFOANE][6];
int nrDispozitive = 0;

time_t minutCurent = 0;

struct Minut {
  time_t start;
  int count;
};

Minut coada[MAX_COADA];
int nrInCoada = 0;

// ---------- TIMP ----------

void sincronizeazaOra() {
  configTime(0, 0, "pool.ntp.org", "time.google.com");

  Serial.print("Sincronizez ora");

  while (time(nullptr) < 1700000000) {
    delay(500);
    Serial.print(".");
  }

  Serial.println(" OK");
}

time_t inceputMinut(time_t t) {
  return t - (t % 60);
}

String isoUtc(time_t t) {
  struct tm tm;
  gmtime_r(&t, &tm);

  char buf[25];

  strftime(
    buf,
    sizeof(buf),
    "%Y-%m-%dT%H:%M:%SZ",
    &tm
  );

  return String(buf);
}

// ---------- WIFI ----------

void conecteazaWiFi() {
  if (WiFi.status() == WL_CONNECTED)
    return;

  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  WiFi.disconnect();   // pornim curat, altfel o încercare veche rămâne „agățată”
  delay(100);
  WiFi.begin(WIFI_SSID, WIFI_PASS);

  Serial.print("Conectare WiFi");

  for (int i = 0;
       i < 40 && WiFi.status() != WL_CONNECTED;
       i++) {

    delay(500);
    Serial.print(".");
  }

  if (WiFi.status() == WL_CONNECTED)
    Serial.println(" OK");
  else {
    // 1 = nu vede rețeaua (nume greșit sau hotspot pe 5 GHz), 4/6 = parolă greșită
    Serial.print(" Nereusit, cod ");
    Serial.println(WiFi.status());
  }
}

// ---------- DISPOZITIVE UNICE ----------

void adaugaDispozitiv(const uint8_t* adresa) {
  for (int i = 0; i < nrDispozitive; i++) {
    if (memcmp(dispozitive[i], adresa, 6) == 0)
      return;
  }

  if (nrDispozitive >= MAX_TELEFOANE)
    return;

  memcpy(dispozitive[nrDispozitive], adresa, 6);

  nrDispozitive++;
}

// ---------- COADA ----------

void adaugaInCoada(time_t start, int count) {
  if (nrInCoada == MAX_COADA) {
    memmove(
      coada,
      coada + 1,
      (MAX_COADA - 1) * sizeof(Minut)
    );

    nrInCoada--;
  }

  coada[nrInCoada++] = {start, count};
}

// ---------- HTTPS ----------

void trimiteCoada() {
  if (nrInCoada == 0)
    return;

  conecteazaWiFi();

  if (WiFi.status() != WL_CONNECTED)
    return;

  String body;

  body.reserve(32 + nrInCoada * 55);
  body = "{\"counts\":[";

  for (int i = 0; i < nrInCoada; i++) {
    if (i > 0)
      body += ",";

    body += "{\"minute\":\"";
    body += isoUtc(coada[i].start);
    body += "\",\"count\":";
    body += coada[i].count;
    body += "}";
  }

  body += "]}";

  WiFiClientSecure client;

  // Pentru demo. In productie se foloseste setCACert.
  client.setInsecure();
  client.setTimeout(10000);

  // aici trebuie doar numele serverului (HOST), nu „https://...”
  if (!client.connect(HOST, 443)) {
    Serial.println("Conectare server nereusita");
    return;
  }

  client.print("POST /api/sensors/");
  client.print(STAND_ID);
  client.print("/counts HTTP/1.1\r\n");

  client.print("Host: ");
  client.print(HOST);
  client.print("\r\n");

  client.print("Content-Type: application/json\r\n");

  client.print("X-Sensor-Key: ");
  client.print(SENSOR_KEY);
  client.print("\r\n");

  client.print("Content-Length: ");
  client.print(body.length());
  client.print("\r\n");

  client.print("Connection: close\r\n\r\n");
  client.print(body);

  unsigned long start = millis();

  while (!client.available() &&
         client.connected() &&
         millis() - start < 10000) {
    delay(10);
  }

  int status = 0;

  if (client.available()) {
    String raspuns = client.readStringUntil('\n');

    if (raspuns.startsWith("HTTP/")) {
      int pozitie = raspuns.indexOf(' ');

      if (pozitie >= 0)
        status = raspuns.substring(
          pozitie + 1,
          pozitie + 4
        ).toInt();
    }
  }

  client.stop();

  Serial.print("Trimis ");
  Serial.print(nrInCoada);
  Serial.print(" minute -> HTTP ");
  Serial.println(status);

  if (status == 200) {
    nrInCoada = 0;
  }
  else if (status == 401) {
    Serial.println("Cheie sau stand gresit");
  }
  else if (status == 404) {
    Serial.println("Adresa nu exista: verifica HOST (fara https://, fara / la final)");
  }
  else if (status == 400) {
    nrInCoada = 0;
  }
}

// ---------- BLUETOOTH ----------

void scaneaza() {
  NimBLEScanResults rezultate =
    scanner->getResults(DURATA_SCANARE, false);

  int apropiate = 0;

  for (int i = 0; i < rezultate.getCount(); i++) {

    const NimBLEAdvertisedDevice* d =
      rezultate.getDevice(i);

    if (d->getRSSI() < PRAG_RSSI)
      continue;

    apropiate++;

    NimBLEAddress adresa = d->getAddress();

    adaugaDispozitiv(adresa.getVal());
  }

  scanner->clearResults();

  Serial.print("Scanare: ");
  Serial.print(apropiate);
  Serial.print(" aproape acum, ");
  Serial.print(nrDispozitive);
  Serial.println(" unice in minutul asta");
}

// ---------- SETUP ----------

void setup() {
  Serial.begin(115200);

  conecteazaWiFi();
  sincronizeazaOra();

  NimBLEDevice::init("");

  scanner = NimBLEDevice::getScan();

  scanner->setActiveScan(false);
  // WiFi și Bluetooth folosesc aceeași antenă: Bluetooth ascultă doar jumătate din timp,
  // altfel WiFi-ul pierde legătura cu hotspotul.
  scanner->setInterval(160);
  scanner->setWindow(80);
  scanner->setDuplicateFilter(false);

  minutCurent = inceputMinut(time(nullptr));

  Serial.println("BrandScope senzor pornit.");
}

// ---------- LOOP ----------

void loop() {
  scaneaza();

  time_t acum = inceputMinut(time(nullptr));

  if (acum != minutCurent) {

    adaugaInCoada(minutCurent, nrDispozitive);

    Serial.print("== Minut ");
    Serial.print(isoUtc(minutCurent));
    Serial.print(": ");
    Serial.print(nrDispozitive);
    Serial.println(" dispozitive unice ==");

    nrDispozitive = 0;
    minutCurent = acum;

    trimiteCoada();
  }
}
