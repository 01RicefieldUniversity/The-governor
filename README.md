# The-governor
A Strategy Game About the Governor of Hungary

**A Kormányzó** – böngészőben futó, 3D-s országmenedzselő játék Magyarország akvarell-hangulatú térképén.
A diktátor leváltása után a te kezedben van az ország: tartsd egyensúlyban a kincstárat, a nép elégedettségét,
a közbiztonságot és a hadsereget, miközben a határokon túl háború és gazdasági válság dúl.

## Játék indítása

**GitHub Pages:** a repó *Settings → Pages* oldalán válaszd a *Deploy from a branch* forrást, ágnak a `main`-t,
mappának a `/ (root)`-ot. Egy-két perc múlva a játék itt érhető el:

<https://01ricefielduniversity.github.io/The-governor/>

**Saját gépen:** a játék ES-modulokat használ, ezért fájlként megnyitva (`file://`) nem indul el – kell hozzá egy
egyszerű helyi webszerver:

```bash
python3 -m http.server 8000
```

Utána nyisd meg a <http://localhost:8000/> címet. Telepíteni, fordítani semmit sem kell.

## Irányítás

| Művelet | Egér / billentyű |
| --- | --- |
| Térkép mozgatása | bal gomb + húzás |
| Nagyítás, kicsinyítés | görgő (vagy a `+` / `−` gombok) |
| Forgatás 90 fokkal | a forgatógombok, illetve `Q` és `E` |
| Építés | kártya húzása a térképre, vagy kattintás a kártyára, majd a térképre |
| Út, vasút | kattintás a kezdő-, majd a végpontra |
| Mégse | `Esc` vagy jobb klikk |
| Szünet / normál / 4× | a felső sáv gombjai, illetve `Szóköz`, `1`, `2` |
| Részletek, lebontás | kattintás egy létesítményre |

## Szabályok röviden

- **Idő:** 1 hónap normál sebességen 2 perc. A létesítmények havonta fizetnek, az adó negyedévente folyik be.
  A játék 2027 januárjában indul, és minden hónap végén automatikusan ment.
- **Adózás:** az optimum az egykulcsos, 5%-os adó. Magasabb kulcs és több sáv: több adóelkerülés, elvándorlás,
  kevesebb bevétel. Az 5. és 6. sáv neve Vagyonadó és VagyonadóPLUSZ. Nulla adó csak legalizált szerencsejátékkal
  és három működő kaszinóvárossal tartható fenn.
- **Kiadások:** rendőrség (ebből lesz a közbiztonság), egészségügy, oktatás (akár NGO-kkal), katonaság, szociális
  kiadások, környezetvédelem.
- **Befektetések:** szél-, nap- és atomerőmű, külszíni bánya, ipari park, termőföld, turisztikai pont, szafari
  vadászpont, kaszinóváros, kereskedelmi átrakó, laktanya, valamint közút és vasút. A hálózatra kötött
  létesítmények többet hoznak.
- **Események:** időnként döntened kell (GMO, ipari parkok eladása, energiahiány, aszály, a „Szövetség” ajándéka,
  szerencsejáték, sorkatonaság…). 2028 augusztusában Horvátország uniót ajánl: ha elfogadod, és vasutat építesz
  a délnyugati határon megjelölt Adria-kapuig, tengeri kijárathoz jut az ország.
- **Győzelem:** 12 hónapon át legalább 85% tetszési index és 85% közbiztonság, 80% feletti haderővel.
- **Vereség:** a haderő 3 hónapig gyengébb a háborús fenyegetésnél (vagy nulla a katonaság támogatása),
  a tetszési index 3 hónapnál tovább 0%, a közbiztonság 3 hónapig 0%, vagy a kincstár 6 hónapig üres.

## Nyelvek

Magyar (alapértelmezett), angol, német, francia és orosz. A nyelv a játék közben is átváltható a Beállítások
(fogaskerék) fülön. Minden szöveg a `js/i18n.js` fájlban található.

## Intró videó

Ha a nyelvválasztás után saját intró videót szeretnél lejátszani, másold be `assets/video/intro.mp4` néven.
Ha a fájl nincs ott, a játék helyette egy rövid, animált címképernyőt mutat. Mindkettő átugorható.

## Felépítés

```
index.html            belépési pont
css/style.css         kezelőfelület
js/main.js            indulás, képernyők, játékciklus
js/sim.js             szimuláció: gazdaság, adó, hangulat, események, győzelem és vereség
js/data.js            térképadatok (határ, városok, folyók, tavak, utak, vasutak), árak és hozamok
js/map3d.js           3D térkép, kamera, házak, járművek, feliratok
js/paint.js           az akvarell térképtextúra megfestése
js/models.js          a létesítmények 3D modelljei
js/ui.js              felső sáv, panelek, építés, felugró események
js/audio.js           zene (véletlen sorrendben) és generált hangeffektek
js/i18n.js            szövegek öt nyelven
assets/               képek, zenék, (intró videó)
vendor/               three.js és az Alegreya betűtípus
```

Az árakat, hozamokat és építési időket a `js/data.js` (`DEFS`, `LINKS`, `BUDGET`), a játékszabályokat a `js/sim.js`
elején lévő állandók határozzák meg, így a játék egyensúlya könnyen hangolható.

## Források és licencek

- A képek és a zenék (`assets/img`, `assets/music`) a repó tulajdonosának saját munkái.
- [three.js](https://threejs.org/) – MIT licenc (`vendor/three/LICENSE`).
- [Alegreya](https://github.com/huertatipografica/Alegreya) betűtípus – SIL Open Font License 1.1 (`vendor/fonts/LICENSE`).

---

**In English:** *The Governor* is a 3D, browser-based country management game played on a watercolour map of Hungary.
It is a static site with no build step: enable GitHub Pages for the `main` branch (root folder) or serve the folder
with any static web server. Languages: Hungarian, English, German, French and Russian.
