/* ==========================================================================
   Opining — dashboard shell
   Vanilla JS, geen dependencies.
     1. Mobiele drawer            → <html data-drawer>
     2. Hoofdnavigatie            → welke view staat aan
     3. Settings-overlay          → <html data-settings> + data-settings-view
     4. Save bar
     5. Setup-guide               → accordeon op het dashboard
     6. Toast                     → bevestiging na opslaan
     7. Zoekpaneel                → <html data-search>
     8. Paginering                → <table data-page>
     9. Tabstreep                 → scrollindicator onder .tabs
     10. Postcodepop              → volledige reeks achter de teller
     11. Systeemkiezer            → <select> over de knop op mobiel
     12. Toetsenbord
   In een SPA vervang je §2 en §3 door de router; de rest blijft 1-op-1.
   ========================================================================== */
(function () {
  "use strict";

  /* De dag waarop dit prototype speelt. Alles wat een datum toont rekent
     hiervandaan, dus hij staat een keer en niet drie keer: anders loopt de
     ene lijst op een andere dag dan de andere zodra je hem verzet.
     Halverwege de maand, zodat je op het dashboard ziet wat een maand doet
     die nog niet voorbij is. */
  var PROTO_VANDAAG = new Date(2026, 8, 15);

  var root    = document.documentElement;
  var sidebar = document.getElementById("sidebar");
  var scrim   = document.getElementById("scrim");
  var savebar = document.getElementById("savebar");

  var btnDrawer   = document.getElementById("drawer-toggle");
  var btnSettings = document.getElementById("open-settings");

  var overlay    = document.getElementById("settings-overlay");
  var btnSetClose = document.getElementById("settings-close");
  var btnSetBack  = document.getElementById("settings-back");
  var setNav      = overlay.querySelector(".set-nav");

  var pageTitle = document.getElementById("page-title");
  var pageIcon  = document.getElementById("page-icon");
  var setTitle  = document.getElementById("set-title");
  var setIcon   = document.getElementById("set-icon");

  var views    = document.querySelectorAll("[data-view]");
  var setViews = document.querySelectorAll("[data-set-view]");

  var mqMobile = window.matchMedia("(max-width: 900px)");
  var lastFocus = null;
  /* Zolang Settings actief staat draagt de sidebar die markering; hiermee
     weten we naar welk paginaitem we terug moeten bij het sluiten. */
  var lastPageItem = sidebar.querySelector(".nav__list .nav__item.is-active");
  var ordersGroup = document.getElementById("orders-group");
  var pageCrumb   = document.getElementById("page-crumb");

  /* ========================================================================
     1. MOBIELE DRAWER
     ======================================================================== */
  function setDrawer(open) {
    root.dataset.drawer = open ? "open" : "closed";
    btnDrawer.setAttribute("aria-expanded", String(open));
    btnDrawer.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    scrim.hidden = !open;
    /* Focus naar de drawer zelf, niet naar het eerste item: iOS Safari ziet
       een programmatische focus als 'zichtbaar' en tekent dan een ring om
       Dashboard die de gebruiker nooit heeft opgeroepen. */
    if (open) {
      /* De burger zit boven de scrim, dus vanaf hier kun je de drawer openen
         terwijl het zoekpaneel nog openstaat. */
      closeSearch();
      sidebar.focus({ preventScroll: true });
    }
  }

  btnDrawer.addEventListener("click", function () { setDrawer(root.dataset.drawer !== "open"); });
  scrim.addEventListener("click", function () { setDrawer(false); });
  mqMobile.addEventListener("change", function (e) {
    if (!e.matches) {
      setDrawer(false);
      /* Naar desktop: daar mag de inhoudskolom niet zonder actief item staan. */
      if (root.dataset.settings === "open") ensureSetActive();
    }
  });

  /* ========================================================================
     2. HOOFDNAVIGATIE
     ======================================================================== */
  function swapIcon(svg, icon) { svg.querySelector("use").setAttribute("href", "#" + icon); }

  function activate(item, scope) {
    scope.querySelectorAll(".nav__item").forEach(function (el) {
      el.classList.remove("is-active");
      el.removeAttribute("aria-current");
    });
    item.classList.add("is-active");
    item.setAttribute("aria-current", "page");
  }

  /* Het dashboard en de statistiekenpagina tonen dezelfde grafiek. Hij blijft
     een kaart die meeverhuist naar de pagina die je bekijkt: een tweede kopie
     zou dezelfde id's nog eens neerzetten, en de grafiekcode hangt daaraan. */
  var dashKaart  = document.getElementById("dash-chart");
  var dashThuis  = dashKaart && dashKaart.parentNode;
  var dashAnker  = dashKaart && dashKaart.nextSibling;
  var statsSlot  = document.getElementById("stats-chart-slot");

  var statsTools = document.getElementById("stats-tools-slot");
  var dashTools  = dashKaart && dashKaart.querySelector(".chart__tools");
  var toolsAnker = dashTools && dashTools.nextSibling;

  function zetGrafiekOp(page) {
    if (!dashKaart || !statsSlot) return;
    var omzetTab = dashKaart.querySelector('.metric[data-metric="revenue"]');

    if (page === "analytics") {
      statsSlot.appendChild(dashKaart);
      /* De kiezer hoort hier bij de pagina, boven de tegels, niet in de kaart.
         Op het dashboard staat hij er niet, dus daar is hij ook verborgen. */
      if (dashTools && statsTools) { statsTools.appendChild(dashTools); dashTools.hidden = false; }
      /* Hier is omzet de enige keuze; stond de grafiek op een andere metriek,
         dan zou de verborgen keuze blijven staan. */
      if (omzetTab && !omzetTab.classList.contains("is-active")) omzetTab.click();
    } else {
      if (dashTools && toolsAnker) dashKaart.insertBefore(dashTools, toolsAnker);
      dashThuis.insertBefore(dashKaart, dashAnker);
      /* Zonder kiezers hoort de grafiek hier vandaag te laten zien. Wat je op
         Analytics koos blijft anders staan, en dat kun je hier niet zien en
         niet terugzetten. */
      if (dashTools) {
        dashTools.hidden = true;
        document.dispatchEvent(new CustomEvent("grafiek-vandaag"));
      }
    }
    /* In een verborgen view meet de kaart 0 breed, dus de tooltips konden hun
       plek niet bepalen; na de verhuizing opnieuw laten tekenen. */
    document.dispatchEvent(new CustomEvent("chart-herteken"));
  }

  /* ---- Een pagina die nog niet ontworpen is -----------------------------
     We doen het dashboard pagina voor pagina. Wat nog geen ontwerp heeft
     kun je beter niet half nabouwen, dus ?wip=email-campaigns zet die ene
     pagina op "under construction". De rest van het dashboard blijft
     gewoon werken: het menu, de titel en het icoon staan er nog, alleen de
     inhoud en de knop erboven vallen weg. Meer dan een pagina mag ook, met
     komma's ertussen. */
  var WIP = (function () {
    var waarde = new URLSearchParams(location.search).get("wip") ||
                 new URLSearchParams(location.hash.slice(1)).get("wip") || "";
    var lijst = {};
    waarde.split(",").forEach(function (naam) {
      naam = naam.trim();
      if (naam) lijst[naam] = true;
    });
    return lijst;
  })();

  function showPage(page, title, icon) {
    /* Een stand die je niet hebt bewaard geldt niet, en de balk hoort niet mee
       naar de volgende pagina. Het gerechtblok zet hem zelf terug. */
    var gerecht = document.querySelector('[data-view="product-edit"]');
    if (gerecht && !gerecht.hidden) document.dispatchEvent(new CustomEvent("gerecht-weg"));

    pageTitle.textContent = title;
    swapIcon(pageIcon, icon);
    /* Een gewone paginawissel verlaat altijd een eventueel aanmaakscherm. */
    pageCrumb.hidden = true;
    var merkje = document.getElementById("page-badge");
    if (merkje) merkje.hidden = true;
    pageIcon.removeAttribute("hidden");
    pageOuder = { page: page, title: title, icon: icon };

    zetGrafiekOp(page);

    var found = false;
    views.forEach(function (v) {
      var match = v.dataset.view === page;
      v.hidden = !match;
      if (match) found = true;
    });

    /* Geen uitgewerkte view? Val terug op de generieke placeholder. */
    if (!found) {
      var generic = document.querySelector('[data-view="generic"]');
      generic.hidden = false;
      document.getElementById("empty-title").textContent = title;
      swapIcon(document.getElementById("empty-icon"), icon);
    }
    syncPageAction(page);
    /* Wie op een bepaalde pagina iets te regelen heeft, hoort het hier. */
    document.dispatchEvent(new CustomEvent("pagina", { detail: page }));
    /* Archive hangt onder Orders: de groep staat open zodra je op een van
       beide staat. Anders dan Menu navigeert de ouder hier wél zelf. */
    ordersGroup.classList.toggle("is-open", page === "orders" || page === "archive");
    document.getElementById("content").scrollTop = 0;
  }

  /* ---- Aanmaakschermen: een niveau dieper binnen een hoofdpagina ----------
     Zelfde patroon als in settings — het pagina-icoon wordt het kruimelpad
     terug naar de lijst. De view eronder is een gewone [data-view]. */
  var pageCrumbIcon = document.getElementById("page-crumb-icon");
  var pageOuder = null;

  function openPageSub(view, titel) {
    var terug = pageOuder;
    views.forEach(function (v) { v.hidden = v.dataset.view !== view; });
    swapIcon(pageCrumbIcon, terug.icon);
    pageCrumb.hidden = false;
    pageIcon.setAttribute("hidden", "");
    pageTitle.textContent = titel;
    pageAction.hidden = true;
    /* Een subpagina mag zijn eigen bediening op de titelregel zetten; heeft hij
       die niet, dan blijven alle blokken gewoon weg. */
    syncPageTools(view);
    document.getElementById("content").scrollTop = 0;
    pageOuder = terug;          /* showPage heeft hem niet overschreven */
  }

  function backToList() {
    /* Wie de balk had overgenomen is hier weg, dus geeft hem terug. */
    savebarVrij();
    /* De stand hoort bij het gerecht, niet bij de lijst. */
    var merkje = document.getElementById("page-badge");
    if (merkje) merkje.hidden = true;
    showPage(pageOuder.page, pageOuder.title, pageOuder.icon);
  }

  /* Op document-niveau: de openende knop staat vaak in de paginakop, buiten
     de content. data-open-view botst niet met het data-sub van settings. */
  document.addEventListener("click", function (e) {
    var open = e.target.closest("[data-open-view]");
    if (open) { openPageSub(open.dataset.openView, open.dataset.viewTitle); return; }

    if (e.target.closest("[data-back-view]")) { backToList(); return; }

    var klaar = e.target.closest("[data-created]");
    if (klaar) { backToList(); showToast(klaar.dataset.created); }
  });

  pageCrumb.addEventListener("click", backToList);

  /* ---- Knoppen op de titelregel op een klein scherm ------------------------
     Twee knoppen naast een paginatitel passen op een telefoon niet. De
     hoofdactie blijft staan, de rest verhuist naar een menu achter drie
     puntjes. Het menu wordt hier uit de knoppen zelf gebouwd: zo staat een
     actie maar één keer in de HTML en kan hij niet uit de pas gaan lopen.
     Welke van de twee je ziet bepaalt de CSS, niet dit script. */
  document.querySelectorAll(".page-head__tools").forEach(function (tools) {
    /* Een blok met een keuzeveld laat zich niet in een menu vouwen; dat vult
       op mobiel toch al zijn eigen regel. */
    if (tools.querySelector("select, .dpick")) return;

    /* Een knop die alleen een menu opent is zelf geen actie; de regels in dat
       menu zijn dat wel, dus die gaan los mee. Wat zo'n knop bij elkaar hield
       gaat niet verloren: zijn naam komt als kopje boven die regels te staan,
       anders zijn het zes losse regels zonder te zeggen waar ze voor zijn. */
    var bij = [];
    var groepen = 0;
    [].forEach.call(tools.children, function (kind) {
      if (kind.matches(".btn:not(.btn--primary):not(.sort__btn)")) { bij.push({ bron: kind, groep: ++groepen }); return; }
      if (!kind.matches(".sort")) return;
      var groep = ++groepen;
      /* Van een gesplitste knop is de hoofdhelft zelf een actie. */
      kind.querySelectorAll(".btn:not(.btn--primary):not(.sort__btn)").forEach(function (knop) {
        bij.push({ bron: knop, groep: groep });
      });
      var opener = kind.querySelector(".sort__btn");
      var kop = opener ? opener.textContent.trim() : "";
      kind.querySelectorAll(".sort__item").forEach(function (regel, i) {
        bij.push({ bron: regel, kop: i === 0 ? kop : "", groep: groep });
      });
    });
    /* Het kopje zegt waar regels vandaan komen, en dat is alleen iets waard
       als er meer dan een plek is. Komt het hele menu uit die ene knop, dan
       herhaalt het kopje zijn naam en is de knop zelf al het kopje. */
    var uitEenKnop = bij.length > 0 && bij.every(function (post) {
      return post.groep === bij[0].groep && post.bron.matches(".sort__item");
    });
    if (uitEenKnop) bij.forEach(function (post) { post.kop = ""; });
    /* Met een hoofdactie blijft die staan en verhuist de rest. Zonder
       hoofdactie gaat alles mee, en dan is een enkele knop het niet waard:
       die past er zelf ook nog wel naast. */
    if (bij.length < (tools.querySelector(".btn--primary") ? 1 : 2)) return;

    var vak = document.createElement("div");
    vak.className = "sort page-head__more";

    var knop = document.createElement("button");
    knop.type = "button";
    knop.className = "icon-btn sort__btn";
    knop.setAttribute("aria-haspopup", "true");
    knop.setAttribute("aria-expanded", "false");
    knop.setAttribute("aria-label", "More actions");
    knop.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-dots"/></svg>';

    var menu = document.createElement("div");
    menu.className = "sort__menu";
    menu.setAttribute("role", "menu");
    menu.hidden = true;

    bij.forEach(function (post) {
      var bron = post.bron;
      if (post.kop) {
        var kop = document.createElement("p");
        kop.className = "sort__head";
        kop.textContent = post.kop;
        menu.appendChild(kop);
      }
      var item = document.createElement("button");
      item.type = "button";
      item.className = "sort__item";
      item.setAttribute("role", "menuitem");
      item.textContent = bron.textContent.trim();
      item.hidden = bron.hidden;
      if (bron.id) item.setAttribute("data-mirror", bron.id);
      /* De knop zelf blijft de actie; het menu-item drukt hem alleen in. */
      item.addEventListener("click", function () {
        sluitFilterMenus();
        bron.click();
      });
      menu.appendChild(item);
    });

    vak.append(knop, menu);
    tools.insertBefore(vak, tools.querySelector(".btn--primary") || null);
  });

  /* ---- Past het nog naast de titel? --------------------------------------
     De knoppen staan rechts van de paginanaam. Hoeveel ruimte daar is hangt
     niet aan de schermbreedte: in de instellingen staat er een navigatie
     naast, en een lange domeinnaam eet de rest op. Daarom meten we het.
     Eerst krijgen de knoppen hun plek terug en kijken we of ze op dezelfde
     regel als de naam staan. Zo niet, dan verhuizen ze naar het menu achter
     de drie puntjes. Staan ze dan nog onder de naam, dan is de naam zelf te
     lang en eindigt die op drie puntjes. */
  var koppen = [].slice.call(document.querySelectorAll(".page-head"));
  var kopWacht = null;
  var kopKijker = null;

  function kopZet(el, naam, aan) {
    if (aan) { if (el.dataset[naam] !== "on") el.dataset[naam] = "on"; }
    else if (el.dataset[naam] !== undefined) delete el.dataset[naam];
  }

  /* Staan de knoppen nog naast de naam, of zijn ze eronder gezakt? */
  function kopPast(kop, tools) {
    var lijn = kop.querySelector(".page-head__line") || kop.querySelector("h1, h2");
    if (!lijn) return true;
    return tools.getBoundingClientRect().top < lijn.getBoundingClientRect().bottom;
  }

  function meetKop(kop) {
    var tools = kop.querySelector(".page-head__tools:not([hidden])");
    kopZet(kop, "kort", false);
    if (!tools || !tools.getClientRects().length) return;

    var menu = tools.querySelector(".page-head__more");
    if (menu) kopZet(tools, "krap", false);
    if (kopPast(kop, tools)) return;

    if (menu) {
      kopZet(tools, "krap", true);
      if (kopPast(kop, tools)) return;
    }
    kopZet(kop, "kort", true);
  }

  function meetKoppen() {
    koppen.forEach(meetKop);
    /* Onze eigen aanpassingen hoeven geen nieuwe meting uit te lokken. */
    if (kopKijker) kopKijker.takeRecords();
  }

  /* Een titel die verandert, een blok knoppen dat in beeld komt, een venster
     dat smaller wordt: allemaal reden om opnieuw te kijken. Eenmaal per
     beeldje is genoeg. */
  function meetStraks() {
    if (kopWacht) return;
    kopWacht = requestAnimationFrame(function () { kopWacht = null; meetKoppen(); });
  }

  if (window.MutationObserver) {
    kopKijker = new MutationObserver(meetStraks);
    koppen.forEach(function (k) {
      kopKijker.observe(k, { subtree: true, childList: true, characterData: true, attributes: true });
    });
  }
  window.addEventListener("resize", meetStraks);
  meetKoppen();

  /* ---- Doorverwijzen naar de plek waar de taak hoort ---------------------
     De knoppen in de setup-guide sturen je naar een pagina in de sidebar
     (data-goto-page) of naar een settingspagina (data-goto-set). Ze klikken
     het echte navigatie-item aan, zodat markering, titel en icoon precies
     hetzelfde lopen als wanneer je er zelf heen navigeert. */
  document.addEventListener("click", function (e) {
    var naar = e.target.closest("[data-goto-page], [data-goto-set]");
    if (!naar) return;
    e.preventDefault();

    if (naar.dataset.gotoPage) {
      /* Staat de settings-overlay open, dan moet die eerst weg: anders klik
         je een pagina aan die je niet ziet. */
      if (root.dataset.settings === "open") closeSettings();
      var pagina = sidebar.querySelector('.nav__item[data-page="' + naar.dataset.gotoPage + '"]');
      /* Niet klikken maar navigeren: op een telefoon klapt een klik op de
         regel Orders alleen zijn groep open, en dan kom je er niet. */
      if (pagina) gaNaarPagina(pagina);
      return;
    }

    openSettings();
    var rij = setNav.querySelector('.nav__item[data-set="' + naar.dataset.gotoSet + '"]');
    if (rij) rij.click();

    /* Een pagina met meerdere kaarten kan ergens halverwege bedoeld zijn:
       data-goto-anchor zegt bij welke. Pas in het volgende beeld, want de
       overlay staat nu nog op zijn plek te komen. */
    var anker = naar.dataset.gotoAnchor && document.getElementById(naar.dataset.gotoAnchor);
    if (anker) requestAnimationFrame(function () { schuifNaar(anker); });
  });

  /* Niet helemaal bovenaan tegen de rand, maar met dezelfde lucht erboven als
     een kaart elders op de pagina heeft. Op een telefoon plakt de terugknop
     aan de bovenkant; wat daaronder valt is niet te zien, dus die hoogte
     telt mee. */
  function schuifNaar(el) {
    var kaart = el.closest(".card") || el;
    var balk = overlay.querySelector(".set-back");
    var dek = balk && getComputedStyle(balk).position === "sticky" ? balk.offsetHeight : 0;
    overlay.scrollTop += kaart.getBoundingClientRect().top - overlay.getBoundingClientRect().top - dek - 16;
  }
  /* ---- Zoeken binnen een paneel ------------------------------------------
     De knop rechts in de panel-kop wisselt die kop om naar een zoekveld met
     een filterknop. De tabelkop blijft staan: je zoekt in dezelfde lijst,
     niet in een nieuw scherm. */
  /* data-filters is "Naam:waarde|waarde;Naam=waarde|waarde" — één plek per
     paneel om de filters te benoemen. Met een dubbele punt mag je meerdere
     waarden tegelijk aanvinken; met een = kies je er één, want zoiets als een
     bedragklasse sluit elkaar uit. */
  function leesFilters(psearch) {
    return (psearch.dataset.filters || "").split(";").filter(Boolean).map(function (deel) {
      var punt = deel.indexOf(":");
      var isGelijk = deel.indexOf("=");
      var knip = punt < 0 || (isGelijk >= 0 && isGelijk < punt) ? isGelijk : punt;
      if (knip < 0) return { naam: deel, waarden: [], een: false };
      return {
        naam: deel.slice(0, knip),
        een: deel.charAt(knip) === "=",
        waarden: deel.slice(knip + 1).split("|").filter(Boolean)
      };
    });
  }

  /* De tab die je meenam: alleen wegklikbaar, want de waarde ligt al vast. */
  function chipVanTab(psearch, label) {
    var chip = document.createElement("span");
    chip.className = "fchip";
    /* De tab noemt een waarde, niet een filter; het filter dat die waarde
       kent is daarmee vergeven, dus daar hoort deze chip bij. */
    var van = leesFilters(psearch).filter(function (f) {
      return f.waarden.some(function (w) { return w.toLowerCase() === label.toLowerCase(); });
    })[0];
    if (van) chip.dataset.naam = van.naam;
    chip.append(label);
    var weg = document.createElement("button");
    weg.type = "button";
    weg.className = "fchip__x";
    weg.setAttribute("aria-label", "Remove filter " + label);
    weg.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-close"/></svg>';
    chip.appendChild(weg);
    return chip;
  }

  var chipTeller = 0;
  /* Een toegevoegd filter klapt open met zijn waarden; je kiest er nul of meer,
     of één als het filter dat zo heeft opgeschreven. */
  function chipVanFilter(filter) {
    var chip = document.createElement("span");
    chip.className = "fchip fchip--drop";
    chip.dataset.naam = filter.naam;

    var knop = document.createElement("button");
    knop.type = "button";
    knop.className = "fchip__label";
    knop.setAttribute("aria-expanded", "false");
    knop.innerHTML = '<span class="fchip__waarde"></span><svg class="icon fchip__caret" aria-hidden="true"><use href="#i-caret"/></svg>';

    var menu = document.createElement("div");
    menu.className = "fchip__menu";
    menu.hidden = true;
    /* Een naam per chip, zodat twee chips elkaars rondjes niet uitzetten. */
    var groep = "fopt-" + (++chipTeller);
    filter.waarden.forEach(function (waarde) {
      var optie = document.createElement("label");
      optie.className = filter.een ? "fopt fopt--een" : "fopt";
      optie.innerHTML = filter.een
        ? '<input type="radio" name="' + groep + '" /><span></span>'
        : '<input type="checkbox" /><span></span>';
      optie.querySelector("span").textContent = waarde;
      menu.appendChild(optie);
    });
    /* Een periode die je zelf kiest past in geen enkel rijtje, dus daar
       horen twee datums bij. Ze staan in dezelfde lijst en niet in een
       venster erbovenop: de lijst wordt er gewoon langer van. */
    if (filter.waarden.indexOf("Custom") >= 0) {
      var eigen = document.createElement("div");
      eigen.className = "fdate";
      [["Starting", "van"], ["Ending", "tot"]].forEach(function (paar) {
        var naam = document.createElement("label");
        naam.className = "fdate__naam";
        naam.setAttribute("for", "fdate-" + paar[1] + "-" + groep);
        naam.textContent = paar[0];
        var veld = document.createElement("input");
        veld.className = "input";
        veld.type = "date";
        veld.id = "fdate-" + paar[1] + "-" + groep;
        veld.dataset.grens = paar[1];
        eigen.appendChild(naam);
        eigen.appendChild(veld);
      });
      menu.appendChild(eigen);
    }

    var leeg = document.createElement("button");
    leeg.type = "button";
    leeg.className = "fchip__clear";
    leeg.textContent = "Clear";
    menu.appendChild(leeg);

    /* Het kruisje hoort bij een chip die iets doet; zolang er niets is
       aangevinkt filtert hij niet en valt er ook niets weg te halen. */
    var weg = document.createElement("button");
    weg.type = "button";
    weg.className = "fchip__x";
    weg.hidden = true;
    weg.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-close"/></svg>';

    chip.append(knop, weg, menu);
    syncChip(chip);
    return chip;
  }

  /* De chip zegt waarop je filtert, niet waarop je zóu kunnen filteren: zodra
     er iets aanstaat draagt hij de gekozen waarden, met een kruisje ernaast. */
  function syncChip(chip) {
    var naam = chip.dataset.naam || "";
    var aan = [].slice.call(chip.querySelectorAll("input:checked")).map(function (i) {
      return i.nextElementSibling.textContent.trim();
    });
    var label = chip.querySelector(".fchip__waarde");
    var weg = chip.querySelector(".fchip__x");

    /* Of de eigen periode aanstaat bepalen we hier, want deze functie loopt
       ook bij Clear en bij het kruisje op de chip. Alleen een chip met
       datumvelden raakt het bereik aan; een ander filter laat het met rust. */
    if (chip.querySelector("[data-grens]")) {
      var eigenAan = aan.some(function (w) { return w.toLowerCase() === "custom"; });
      chip.classList.toggle("is-eigen", eigenAan);
      if (!eigenAan) chip.querySelectorAll("[data-grens]").forEach(function (veld) { veld.value = ""; });
      archiefReeks = eigenAan ? reeksVanChip(chip) : null;
    }

    /* Bij een zelfgekozen periode staat er niet "Custom" maar waar je naar
       kijkt. Zolang er nog geen twee datums zijn blijft het woord staan. */
    var eigenReeks = chip.classList.contains("is-eigen") && reeksVanChip(chip);

    /* Meer dan twee wordt te lang voor een chip; dan telt hij de rest op. */
    label.textContent = eigenReeks ? reeksTekst(eigenReeks.van, eigenReeks.tot)
      : !aan.length ? naam
      : aan.length <= 2 ? aan.join(", ")
      : aan.slice(0, 1).join("") + " +" + (aan.length - 1);

    chip.classList.toggle("is-active", aan.length > 0);
    weg.hidden = !aan.length;
    weg.setAttribute("aria-label", "Remove filter " + naam);
    chip.querySelector(".fchip__label").setAttribute("aria-label", naam + (aan.length ? ": " + aan.join(", ") : ""));
  }

  /* Alles wissen hoort er alleen te staan zodra er iets te wissen valt. */
  function syncClearAll(psearch) {
    /* Een kop die alleen zoekt heeft geen filterrij, en dus ook geen knop om
       die leeg te maken. */
    var leeg = psearch.querySelector(".fclear");
    if (leeg) leeg.hidden = !psearch.querySelector(".fchip");
    /* Staat elk filter dat deze lijst kent er al, dan valt er niets meer toe te
       voegen en hoort de knop weg. Bij een lijst met alleen Status is dat na de
       eerste keuze al zo. */
    var toevoegen = psearch.querySelector(".fadd");
    if (toevoegen) toevoegen.hidden = !vrijeFilters(psearch).length;
  }

  /* De filters die nog niet als chip in de regel staan. */
  function vrijeFilters(psearch) {
    /* Welk filter een chip bezet staat op de chip zelf; zijn label toont de
       gekozen waarden, dus daaraan was het filter niet te herkennen. */
    var gebruikt = [].map.call(psearch.querySelectorAll(".fchip"), function (chip) {
      return (chip.dataset.naam || chip.textContent).trim().toLowerCase();
    });
    return leesFilters(psearch).filter(function (filter) {
      return gebruikt.indexOf(filter.naam.toLowerCase()) < 0;
    });
  }

  /* Een menu in een vak dat zijn inhoud afknipt — een schuivende tabel, een
     omlijnde lijst met ronde hoeken — wordt door dat vak afgesneden. Het komt
     daarom los in het venster te hangen, met de rechterkant onder de knop. Valt
     het onderaan buiten beeld, dan klapt het boven de knop open. */
  /* Hangt er boven dit menu iets dat afknipt? Dat was een lijstje klassen,
     maar die lijst liep steeds achter: elk paneel knipt af om zijn hoeken
     rond te houden, en een menu dat net langer is dan de lijst eronder viel
     er doormidden. Nu kijkt hij gewoon of er iets afknipt, wat het ook is. */
  function knipperBoven(el) {
    for (var ouder = el.parentElement; ouder && ouder !== document.body; ouder = ouder.parentElement) {
      var stand = getComputedStyle(ouder);
      if (stand.overflowX !== "visible" || stand.overflowY !== "visible") return ouder;
    }
    return null;
  }

  function zetMenuVast(knop, menu, naarLinks) {
    menu.classList.remove("sort__menu--vast");
    menu.style.top = menu.style.left = "";
    if (!knipperBoven(menu)) return;

    /* Eerst losmaken, dan meten: zolang hij in de cel hangt knijpt de tabel
       hem smal, en dan klopt de berekende plek niet. */
    menu.classList.add("sort__menu--vast");
    var k = knop.getBoundingClientRect();
    var m = menu.getBoundingClientRect();
    /* Een menu bij een knop rechts in beeld lijnt rechts uit; een filter in
       de kop hangt onder zijn eigen chip en dus links. */
    var wil = naarLinks ? k.left : k.right - m.width;
    var links = Math.min(Math.max(8, wil), innerWidth - m.width - 8);
    var boven = k.bottom + 6;
    if (boven + m.height > innerHeight - 8) boven = Math.max(8, k.top - 6 - m.height);
    menu.style.left = Math.round(links) + "px";
    menu.style.top = Math.round(boven) + "px";

    /* Hij hangt op een vaste plek, dus schuiven zou hem laten zweven. */
    addEventListener("scroll", function () { sluitFilterMenus(); }, { capture: true, once: true });
  }

  function sluitFilterMenus(behalve) {
    document.querySelectorAll(".fmenu, .fchip__menu, .sfilter__menu, .sort__menu, .umenu__list").forEach(function (m) {
      if (m !== behalve && m.classList.contains("sort__menu--vast")) {
        m.classList.remove("sort__menu--vast");
        m.style.top = m.style.left = "";
      }
      if (m !== behalve) m.hidden = true;
    });
    document.querySelectorAll(".psearch__filter, .fchip__label, .sfilter__btn, .sort__btn, .umenu__btn").forEach(function (b) {
      b.setAttribute("aria-expanded", "false");
    });
  }

  /* De actieve inperking: bij Orders een statusfilter, elders de gekozen tab. */
  /* De zoekknop staat meestal in de kopbalk zelf; bij de bestellingen staat hij
     op de titelregel en wijst hij met data-head naar de balk die hij opent. */
  function kopVan(knop) {
    return knop.dataset.head ? document.querySelector(knop.dataset.head)
                             : knop.closest(".panel__head");
  }
  function knopVan(kop) {
    return kop.querySelector(".panel__tool")
        || document.querySelector('.panel__tool[data-head="#' + kop.id + '"]');
  }

  function actieveInperking(kop) {
    var s = kop.querySelector(".sfilter__label");
    if (s) return s.textContent.trim();
    var tab = kop.querySelector(".tab.is-active");
    if (!tab) return "";
    /* Een tab mag anders heten dan de waarde waarop hij filtert. */
    if (tab.dataset.value) return tab.dataset.value;
    return tab.textContent.replace(/\s*[\d.]+\s*$/, "").trim();
  }

  function vulFilterMenu(psearch) {
    var menu = psearch.querySelector(".fmenu");
    /* Elke keer opnieuw: wat je net hebt toegevoegd hoort er niet meer in te
       staan. */
    menu.innerHTML = "";
    vrijeFilters(psearch).forEach(function (filter) {
      var knop = document.createElement("button");
      knop.type = "button";
      knop.className = "fmenu__item";
      knop.setAttribute("role", "menuitem");
      knop.textContent = filter.naam;
      menu.appendChild(knop);
    });
  }

  /* ---- Wat het filter overlaat -------------------------------------------
     Zoekwoord en aangevinkte waarden samen bepalen welke rijen blijven staan.
     Een rij valt af zodra hij aan één van de twee niet voldoet: het zoekwoord
     moet ergens in de rij staan, en van elk filter mét vinkjes moet minstens
     één waarde in de rij staan. Zoeken op de tekst van de rij is voor deze
     lijsten genoeg; in productie filtert de server op de velden zelf. */
  function rijTekst(rij) {
    /* De menukaart is geen tabel maar een lijst; daar is de hele regel de
       tekst waarop gezocht wordt. */
    if (!rij.cells) {
      /* Wat een regel is maar niet toont — de status, het soort en de
         betaalwijze van een bestelling — telt net zo goed mee als wat erop
         staat. */
      var los = [rij.textContent, rij.dataset.filter || "", rij.dataset.type || "",
                 rij.dataset.wish || "", rij.dataset.method || ""];
      return los.join(" ").replace(/\s+/g, " ").trim().toLowerCase();
    }
    var stukken = [];
    [].slice.call(rij.cells).forEach(function (cel) {
      /* De actiekolom is bediening, geen gegeven: zonder deze uitzondering
         matcht een knop met het woord "Kitchen" op iedere rij. */
      if (cel.querySelector(".rowact")) return;
      stukken.push(cel.textContent);
    });
    /* Een bezorggebied toont maar één postcode; de rest zit achter de +6. Op
       die verborgen codes moet je net zo goed kunnen zoeken. */
    rij.querySelectorAll("[data-codes]").forEach(function (n) { stukken.push(n.dataset.codes); });
    /* Staat de waarde nergens in de tekst — een status die alleen als knop
       bestaat — dan draagt de rij hem in data-filter. */
    if (rij.dataset.filter) stukken.push(rij.dataset.filter);
    /* Een klant toont zijn mailadres niet meer in de lijst; zoeken erop
       hoort gewoon te blijven werken. */
    if (rij.dataset.mail) stukken.push(rij.dataset.mail);
    return stukken.join(" ").replace(/\s+/g, " ").trim().toLowerCase();
  }

  function toonGeenResultaten(panel, leeg) {
    var melding = panel.querySelector(".panel__empty");
    if (!melding) {
      melding = document.createElement("p");
      melding.className = "panel__empty";
      melding.textContent = "No results.";
      var wrap = panel.querySelector(".table-wrap");
      if (wrap) wrap.after(melding);
      else panel.appendChild(melding);
    }
    melding.hidden = !leeg;
  }

  /* Lijsten zonder echte paginering dragen een vaste teller ("1–8 of 12"):
     die suggereert een server met meer rijen dan hier staan. Zodra je filtert
     klopt dat niet meer, dus dan vertelt de teller wat er écht overblijft en
     zijn de bladerknoppen uit. Filter weg, oude tekst terug. */
  /* Een pagina draagt vijfentwintig regels. Bladeren heeft pas zin voorbij een
     volle pagina: de vaste teller doet alsof er meer op de server staan, maar
     of je kunt bladeren hangt af van wat er werkelijk in de lijst staat. */
  var PAGINA = 25;

  /* ---- Sorteren -----------------------------------------------------------
     Een sorteerknop die niets doet is een knop die liegt. Het gekozen veld
     draagt waarop gesorteerd wordt (een kolom of een getal op de regel) en
     welke kant zijn bovenste richting op gaat; de onderste is de andere. */
  function sorteerWaarde(rij, sleutel) {
    if (sleutel[0] === "num") return Number(rij.dataset[sleutel[1]]) || 0;
    var cel = rij.cells[Number(sleutel[1])];
    return cel ? cel.textContent.trim().toLowerCase() : "";
  }

  function pasSortering(blok) {
    var veld = blok.querySelector('[data-sort="field"].is-selected');
    if (!veld || !veld.dataset.key) return;
    var panel = blok.closest(".panel");
    var tabel = panel && panel.querySelector("table");
    if (!tabel || !tabel.tBodies[0]) return;

    var richtingen = blok.querySelectorAll('[data-sort="dir"]');
    var andersom = richtingen[1] && richtingen[1].classList.contains("is-selected");
    var oplopend = (veld.dataset.first !== "desc") !== !!andersom;
    var sleutel = veld.dataset.key.split(":");

    var rijen = [].slice.call(tabel.tBodies[0].rows);
    rijen.sort(function (p, q) {
      var x = sorteerWaarde(p, sleutel), y = sorteerWaarde(q, sleutel);
      if (x < y) return oplopend ? -1 : 1;
      if (x > y) return oplopend ? 1 : -1;
      return 0;
    });
    rijen.forEach(function (r) { tabel.tBodies[0].appendChild(r); });
    /* Wie bladert kijkt daarna naar andere regels op pagina een. */
    if (tabel.herpagineer) tabel.herpagineer();
  }

  function zetPagerZichtbaar(panel, aantal) {
    var voet = panel.querySelector(".pager");
    if (!voet) return;
    /* Een vaste teller zegt hoeveel er in het echt zijn; daar hangt het van af
       of er een tweede pagina bestaat, niet van de steekproef in de HTML. */
    var teller = voet.querySelector(".pager__count");
    var vast = teller && (teller.dataset.vast !== undefined ? teller.dataset.vast : teller.innerHTML);
    var totaal = vast && vast.indexOf(" of ") !== -1
      ? Number(vast.split(" of ").pop().replace(/[^0-9]/g, ""))
      : aantal;
    voet.hidden = (isFinite(totaal) && totaal ? totaal : aantal) <= PAGINA;
  }

  /* Bij het laden staat er nog geen filter; zonder deze ronde blijft een voet
     staan onder een lijst die in zijn geheel op de pagina past. */
  document.querySelectorAll(".panel").forEach(function (panel) {
    if (!panel.querySelector(".pager") || panel.querySelector("table[data-page]")) return;
    zetPagerZichtbaar(panel, panel.querySelectorAll("tbody tr").length);
  });

  function syncVastePager(panel, actief, aantal) {
    var voet = panel.querySelector(".pager");
    if (!voet) return;
    zetPagerZichtbaar(panel, actief ? aantal : panel.querySelectorAll("tbody tr").length);
    var teller = voet.querySelector(".pager__count");
    if (!teller) return;
    if (teller.dataset.vast === undefined) teller.dataset.vast = teller.innerHTML;

    voet.querySelectorAll(".pager__btn").forEach(function (b, i) {
      b.disabled = actief || (i === 0);
    });
    teller.innerHTML = actief
      ? (aantal ? "<b>1&ndash;" + aantal + "</b> of " + aantal : "<b>0</b> results")
      : teller.dataset.vast;
  }

  /* Eén ingang voor alle inperkingen op een paneel. Buiten de zoekstand is dat
     de gekozen tab of het statusfilter; erbinnen zijn het het zoekwoord en de
     chips, want de tab is dan als chip meegenomen. */
  /* De meeste filters kijken naar de tekst van een regel. Een bedragklasse of
     een termijn staat daar niet in: die rekent met wat de regel aan gegevens
     draagt. Een filter zonder regel hieronder blijft gewoon op tekst zoeken. */
  /* ---- Een periode die je zelf kiest -------------------------------------
     De twee velden staan onder in dezelfde lijst, zichtbaar zodra Custom
     aanstaat. Zodra er een begin en een eind in staan filtert hij mee en
     draagt de chip het bereik in plaats van het woord Custom. */
  var MAAND = ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
               "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  function reeksDatum(waarde) {
    var deel = (waarde || "").split("-");
    if (deel.length !== 3) return null;
    var d = new Date(Number(deel[0]), Number(deel[1]) - 1, Number(deel[2]));
    return isNaN(d.getTime()) ? null : d;
  }

  /* Het bereik van een chip, of niets zolang het niet compleet of omgekeerd
     is: half ingevuld filteren zou de lijst leegmaken terwijl je nog bezig
     bent. */
  function reeksVanChip(chip) {
    var vanVeld = chip.querySelector('[data-grens="van"]');
    var totVeld = chip.querySelector('[data-grens="tot"]');
    if (!vanVeld || !totVeld) return null;
    var van = reeksDatum(vanVeld.value);
    var tot = reeksDatum(totVeld.value);
    if (!van || !tot || van > tot) return null;
    /* Tot en met: de hele einddag telt mee. */
    return { van: van, tot: new Date(tot.getFullYear(), tot.getMonth(), tot.getDate(), 23, 59, 59) };
  }

  /* Verdwijnt de chip met de datums, dan hoort het bereik ook te vervallen;
     anders blijft hij hangen voor de volgende keer dat je Custom kiest. */
  function vergeetReeks(chip) {
    if (chip && chip.querySelector("[data-grens]")) archiefReeks = null;
  }

  function reeksTekst(van, tot) {
    function kort(d) { return d.getDate() + " " + MAAND[d.getMonth()] + " " + d.getFullYear(); }
    return van.toDateString() === tot.toDateString() ? kort(van) : kort(van) + " – " + kort(tot);
  }

  /* Hele dagen tussen vandaag en een datum: 0 is vandaag, 1 is gisteren.
     Met uren rekenen zou een bestelling van gisteravond vandaag noemen. */
  function dagenGeleden(datum) {
    var nu = new Date();
    var a = new Date(nu.getFullYear(), nu.getMonth(), nu.getDate());
    var b = new Date(datum.getFullYear(), datum.getMonth(), datum.getDate());
    return Math.round((a - b) / 86400000);
  }

  /* Het zelfgekozen bereik; null zolang het niet compleet is. Er is er maar
     een tegelijk, dus hij staat hier. */
  var archiefReeks = null;

  var FILTERREGELS = {
    /* Een bezorger staat aan of uit; dat staat op zijn rij en nergens in de
       tekst, dus de tab kan er niet naar zoeken. */
    Duty: function (rij, waarde) {
      var rijdt = rij.dataset.on !== "no";
      return waarde.indexOf("offline") !== -1 ? !rijdt : rijdt;
    },
    "Total orders": function (rij, waarde) {
      var n = Number(rij.dataset.orders);
      if (isNaN(n)) return false;
      if (waarde.indexOf("0 ") === 0) return n === 0;
      if (waarde.indexOf("1 ") === 0) return n === 1;
      if (waarde.indexOf("2-9") === 0) return n >= 2 && n <= 9;
      return n >= 10;
    },
    "Lifetime value": function (rij, waarde) {
      var n = Number(rij.dataset.spent);
      if (isNaN(n)) return false;
      if (waarde.indexOf("low") === 0) return n < 100;
      if (waarde.indexOf("medium") === 0) return n >= 100 && n < 500;
      if (waarde.indexOf("high") === 0) return n >= 500 && n < 1000;
      return n >= 1000;
    },
    /* Wanneer hij voor het laatst bestelde, geteld in dagen terug. */
    "Order timeframe": function (rij, waarde) {
      var d = Number(rij.dataset.lastdays);
      if (isNaN(d)) return false;
      /* De woorden komen uit een filtermenu of van een tab ("Ordered today"),
         dus kijken we waar ze over gaan, niet waar ze mee beginnen. */
      if (waarde.indexOf("last 7") !== -1) return d <= 7;
      if (waarde.indexOf("last 30") !== -1) return d <= 30;
      if (waarde.indexOf("last 90") !== -1) return d <= 90;
      if (waarde.indexOf("today") !== -1) return d === 0;
      return d <= 365;
    },
    /* Hier juist andersom: wie al die tijd niets besteld heeft. */
    "Last order": function (rij, waarde) {
      var d = Number(rij.dataset.lastdays);
      if (isNaN(d)) return false;
      if (waarde.indexOf("30 days") !== -1) return d > 30;
      if (waarde.indexOf("90 days") !== -1) return d > 90;
      if (waarde.indexOf("6 months") !== -1) return d > 182;
      return d > 365;
    },
    /* De bestellingen van een klant: hoeveel dagen geleden elke bestelling
       was, en of hij bezorgd of afgehaald is. */
    "Order date": function (rij, waarde) {
      var d = Number(rij.dataset.ago);
      if (isNaN(d)) return false;
      if (waarde.indexOf("last 7") !== -1) return d <= 7;
      if (waarde.indexOf("last 30") !== -1) return d <= 30;
      if (waarde.indexOf("last 90") !== -1) return d <= 90;
      return d <= 365;
    },
    /* Wanneer een bestelling bezorgd is. De rij draagt hoeveel minuten dat
       geleden is; daar maken we een datum van en tellen we hele dagen mee,
       want "gisteren" gaat over de dag en niet over 24 uur. Een eigen
       bereik staat in archiefReeks en heeft geen vast woord, dus alles wat
       geen bekende periode is valt daarop terug. */
    Date: function (rij, waarde) {
      var minuten = Number(rij.dataset.ago);
      if (isNaN(minuten)) return false;
      var datum = new Date(Date.now() - minuten * 60000);
      if (waarde.indexOf("yesterday") !== -1) return dagenGeleden(datum) === 1;
      if (waarde.indexOf("today") !== -1) return dagenGeleden(datum) === 0;
      if (waarde.indexOf("last 7") !== -1) return dagenGeleden(datum) <= 7;
      if (waarde.indexOf("last 30") !== -1) return dagenGeleden(datum) <= 30;
      if (waarde.indexOf("last 90") !== -1) return dagenGeleden(datum) <= 90;
      if (waarde.indexOf("last year") !== -1) return dagenGeleden(datum) <= 365;
      /* Custom zonder twee datums perkt nog niets in. */
      if (!archiefReeks) return true;
      return datum >= archiefReeks.van && datum <= archiefReeks.tot;
    },
    /* Hoe er betaald is. Welke kaart of welke app maakt voor de keuken niets
       uit; of het geld al binnen is wel, want daar hangt aan of de bezorger
       nog moet afrekenen aan de deur. */
    Payment: function (rij, waarde) {
      var contant = (rij.dataset.method || "").toLowerCase() === "cash";
      return waarde.indexOf("cash") !== -1 ? contant : !contant;
    },
    /* Hoe een korting bij de gast terechtkomt: vanzelf, of doordat hij een
       code intypt. Dat staat op de rij en niet in de tekst, dus de tab kan
       er niet naar zoeken. */
    Method: function (rij, waarde) {
      var code = rij.dataset.method === "code";
      return waarde.indexOf("code") !== -1 ? code : !code;
    },
    "Order type": function (rij, waarde) {
      var afhalen = rij.cells[2].textContent.trim() === "Takeaway";
      return waarde.indexOf("takeaway") === 0 ? afhalen : !afhalen;
    }
  };

  function voldoet(rij, tekst, eisen) {
    return eisen.every(function (eis) {
      var regel = FILTERREGELS[eis.naam];
      return eis.waarden.some(function (waarde) {
        return regel ? regel(rij, waarde) : tekst.indexOf(waarde) !== -1;
      });
    });
  }

  function pasPaneelFilter(kop) {
    /* Een zoekbalk hoeft niet boven de lijst te staan die hij doorzoekt: met
       data-list wijst hij hem aan. */
    var panel = kop && (kop.dataset.list
      ? document.querySelector(kop.dataset.list)
      : kop.closest(".panel"));
    if (!panel) return;
    var tabel = panel.querySelector("table");
    var groepen = panel.querySelectorAll(".group");
    if ((!tabel || !tabel.tBodies[0]) && !groepen.length) return;

    var zoekt = kop.classList.contains("is-searching");
    var zoek = "";
    var eisen = [];

    if (zoekt) {
      var psearch = kop.querySelector(".psearch");
      zoek = psearch.querySelector("input[type='search']").value.trim().toLowerCase();
      /* Elke chip levert één eis: een lijstje waarden waarvan er één moet
         kloppen. Een opengeklapte chip zonder vinkjes perkt niets in. */
      psearch.querySelectorAll(".fchip").forEach(function (chip) {
        var aan = [].slice.call(chip.querySelectorAll("input:checked")).map(function (i) {
          return i.nextElementSibling.textContent.trim().toLowerCase();
        });
        var naam = (chip.dataset.naam || "").trim();
        if (aan.length) { eisen.push({ naam: naam, waarden: aan }); return; }
        /* De chip die je vanuit de tab meenam draagt zijn waarde in het label. */
        if (!chip.classList.contains("fchip--drop")) {
          eisen.push({ naam: naam, waarden: [chip.textContent.trim().toLowerCase()] });
        }
      });
    } else {
      var gekozen = actieveInperking(kop);
      /* Een tabstreep kan een filter zijn dat rekent in plaats van zoekt; dan
         staat de naam ervan op de streep. */
      var tabs = kop.querySelector("[data-filter-name]");
      if (gekozen && !/^All\b/i.test(gekozen)) {
        eisen.push({ naam: tabs ? tabs.dataset.filterName : "", waarden: [gekozen.toLowerCase()] });
      }
    }

    /* De menukaart: gerechten in groepen in plaats van rijen in een tabel. Een
       groep waarvan niets overblijft gaat zelf ook weg, anders staat er een
       kopje boven een leeg vak. */
    if (!tabel) {
      var overLijst = 0;
      /* Welke groep bovenaan staat hangt van het filter af; die draagt geen
         streep boven zich. */
      var eerst = true;
      groepen.forEach(function (groep) {
        var zichtbaar = 0;
        /* De menukaart heeft .prod, de bestellingen .ocard; verder is het
           filteren identiek. */
        groep.querySelectorAll(".prod, .ocard").forEach(function (rij) {
          var tekst = rijTekst(rij);
          var past = (!zoek || tekst.indexOf(zoek) !== -1) && voldoet(rij, tekst, eisen);
          rij.hidden = !past;
          if (past) zichtbaar++;
        });
        groep.hidden = zichtbaar === 0;
        groep.classList.toggle("group--eerst", !groep.hidden && eerst);
        if (!groep.hidden) eerst = false;
        var teller = groep.querySelector(".group__count");
        if (teller) {
          if (teller.dataset.vast === undefined) teller.dataset.vast = teller.textContent;
          /* De bestellingen noemen zichzelf anders dan de menukaart. */
          var woord = groep.dataset.noun || "product";
          teller.textContent = (zoek || eisen.length)
            ? zichtbaar + " " + woord + (zichtbaar === 1 ? "" : "s")
            : teller.dataset.vast;
        }
        overLijst += zichtbaar;
      });
      toonGeenResultaten(panel, overLijst === 0);
      return;
    }

    var over = 0;
    [].slice.call(tabel.tBodies[0].rows).forEach(function (rij) {
      var tekst = rijTekst(rij);
      var past = (!zoek || tekst.indexOf(zoek) !== -1) && voldoet(rij, tekst, eisen);
      if (past) { delete rij.dataset.filtered; over++; }
      else rij.dataset.filtered = "1";
    });

    /* Heeft de lijst een pager, dan bepaalt die welke overgebleven rijen je
       ziet; zonder pager staan ze er allemaal. */
    if (tabel.herpagineer) {
      tabel.herpagineer();
    } else {
      [].slice.call(tabel.tBodies[0].rows).forEach(function (rij) {
        rij.hidden = !!rij.dataset.filtered;
      });
      syncVastePager(panel, !!(zoek || eisen.length), over);
    }

    toonGeenResultaten(panel, over === 0);
  }

  /* ---- Bedragen -----------------------------------------------------------
     Een bedrag is cijfers met hooguit twee cijfers achter de komma. Alles wat
     daar niet in past komt er niet in: letters, een tweede komma, of een
     derde decimaal. Een punt telt als komma, want op een cijfertoetsenbord
     staat vaak alleen die. Wat je wist of halverwege typt blijft werken, dus
     een leeg veld en een losse komma mogen tijdens het typen. */
  function alsBedrag(tekst) {
    var schoon = "";
    for (var n = 0; n < tekst.length; n++) {
      var teken = tekst.charAt(n);
      if (teken >= "0" && teken <= "9") schoon += teken;
      else if (teken === "." || teken === ",") schoon += ",";
    }
    var deel = schoon.split(",");
    if (deel.length === 1) return deel[0];
    return deel[0] + "," + deel.slice(1).join("").slice(0, 2);
  }

  document.addEventListener("input", function (e) {
    var veld = e.target;
    if (!veld.matches || !veld.matches('input[inputmode="decimal"]')) return;
    var schoon = alsBedrag(veld.value);
    if (schoon === veld.value) return;
    /* De cursor blijft staan waar hij stond, min wat ervoor wegviel. */
    var plek = veld.selectionStart;
    var weg = veld.value.slice(0, plek).length - alsBedrag(veld.value.slice(0, plek)).length;
    veld.value = schoon;
    veld.setSelectionRange(plek - weg, plek - weg);
  });

  /* Het kruisje bestaat alleen zolang er iets staat om weg te halen. */
  function zetKruis(veld) {
    var kruis = veld.parentElement.querySelector(".psearch__clear");
    if (kruis) kruis.hidden = !veld.value;
  }

  /* Tikken in het veld, vinkjes zetten en van tab wisselen werken meteen door. */
  /* Een lijst waarvan de eerste tab geen "All" is staat bij het laden al
     ingeperkt; zonder deze ronde zie je alles terwijl de tab iets anders
     zegt. Bij een lijst die wel met All begint doet hij niets. */
  document.querySelectorAll(".panel__head [data-filter-name]").forEach(function (tabs) {
    pasPaneelFilter(tabs.closest(".panel__head"));
  });

  document.addEventListener("input", function (e) {
    var veld = e.target.closest(".psearch input[type='search']");
    if (!veld) return;
    zetKruis(veld);
    pasPaneelFilter(veld.closest(".panel__head"));
  });
  document.addEventListener("change", function (e) {
    var vink = e.target.closest(".fchip__menu input");
    if (!vink) return;
    var chip = vink.closest(".fchip");
    syncChip(chip);
    /* Custom maakt het menu langer of korter; een menu dat op een vaste plek
       hangt moet dan opnieuw gemeten worden, anders valt het van het scherm. */
    if (!vink.dataset.grens) {
      zetMenuVast(chip.querySelector(".fchip__label"), chip.querySelector(".fchip__menu"), true);
    }
    pasPaneelFilter(chip.closest(".panel__head"));
  });

  function sluitPaneelZoek(kop) {
    kop.classList.remove("is-searching");
    kop.querySelector(".psearch input[type='search']").value = "";
    /* Chips horen bij deze zoekbeurt; bij afbreken vervallen ze met de rest. */
    kop.querySelectorAll(".fchip").forEach(function (c) { vergeetReeks(c); c.remove(); });
    sluitFilterMenus();
    syncClearAll(kop.querySelector(".psearch"));
    pasPaneelFilter(kop);
    knopVan(kop).focus();
  }

  document.addEventListener("click", function (e) {
    var open = e.target.closest(".panel__tool");
    if (open) {
      var kop = kopVan(open);
      var psearch = kop.querySelector(".psearch");
      kop.classList.add("is-searching");

      /* De gekozen tab is al een filter; die blijft staan, anders zou zoeken
         stilletjes over de hele lijst gaan. "All" is geen filter. */
      if (!psearch.querySelector(".fchip")) {
        var label = actieveInperking(kop);
        if (label && !/^All\b/.test(label)) psearch.querySelector(".fadd").before(chipVanTab(psearch, label));
      }
      vulFilterMenu(psearch);
      syncClearAll(psearch);
      /* De meegenomen tab is een echt filter, dus die past hij meteen toe. */
      pasPaneelFilter(kop);
      psearch.querySelector("input[type='search']").focus();
      return;
    }

    var kruis = e.target.closest(".psearch__clear");
    if (kruis) {
      var veldK = kruis.closest(".psearch").querySelector("input[type='search']");
      veldK.value = "";
      zetKruis(veldK);
      pasPaneelFilter(kruis.closest(".panel__head"));
      veldK.focus();
      return;
    }

    var af = e.target.closest(".psearch__cancel");
    if (af) { sluitPaneelZoek(af.closest(".panel__head")); return; }

    var weg = e.target.closest(".fchip__x");
    if (weg) {
      var blok0 = weg.closest(".psearch");
      vergeetReeks(weg.closest(".fchip"));
      weg.closest(".fchip").remove();
      syncClearAll(blok0);
      pasPaneelFilter(blok0.closest(".panel__head"));
      return;
    }

    /* Uitklappen van een filterchip. Het menu wordt op naam gezocht en niet
       als "het element hierna": tussen de knop en het menu staat ook het
       kruisje. */
    var label2 = e.target.closest(".fchip__label");
    if (label2) {
      var m2 = label2.parentNode.querySelector(".fchip__menu");
      var dicht = m2.hidden;
      sluitFilterMenus(dicht ? m2 : null);
      m2.hidden = !dicht;
      label2.setAttribute("aria-expanded", String(dicht));
      if (dicht) zetMenuVast(label2, m2, true);
      return;
    }

    /* Clear haalt het hele filter weg, niet alleen de vinkjes: een chip die
       niets meer inperkt heeft geen reden om te blijven staan. */
    var leegmaken = e.target.closest(".fchip__clear");
    if (leegmaken) {
      var chip2 = leegmaken.closest(".fchip");
      var kop2 = chip2.closest(".panel__head");
      var blok2 = chip2.closest(".psearch");
      vergeetReeks(chip2);
      chip2.remove();
      syncClearAll(blok2);
      pasPaneelFilter(kop2);
      return;
    }

    var alles = e.target.closest(".fclear");
    if (alles) {
      var blok1 = alles.closest(".psearch");
      blok1.querySelectorAll(".fchip").forEach(function (c) { vergeetReeks(c); c.remove(); });
      syncClearAll(blok1);
      pasPaneelFilter(blok1.closest(".panel__head"));
      return;
    }

    /* Accountmenu in de header. */
    var uknop = e.target.closest(".umenu__btn");
    if (uknop) {
      var ul = uknop.nextElementSibling;
      var dichtU = ul.hidden;
      sluitFilterMenus(dichtU ? ul : null);
      ul.hidden = !dichtU;
      uknop.setAttribute("aria-expanded", String(dichtU));
      return;
    }

    var uitloggen = e.target.closest(".umenu__item--out");
    if (uitloggen) { sluitFilterMenus(); showToast("Signed out"); return; }

    /* Account opent de settings-overlay op de accountpagina. Door de regel in
       de navigatie zelf aan te klikken gaat alles mee wat daaraan vastzit: op
       een telefoon schuift de lijst opzij in plaats van te blijven staan. */
    var accountItem = e.target.closest(".umenu__item");
    if (accountItem) {
      sluitFilterMenus();
      openSettings();
      var rij = setNav.querySelector('.nav__item[data-set="account"]');
      if (rij) rij.click();
      return;
    }

    /* Sorteren: openen, en daarna twee keuzes die los van elkaar staan —
       waarop je sorteert en in welke richting. Het menu blijft daarom open. */
    var sortKnop = e.target.closest(".sort__btn");
    if (sortKnop) {
      var som = sortKnop.nextElementSibling;
      var dichtSort = som.hidden;
      sluitFilterMenus(dichtSort ? som : null);
      som.hidden = !dichtSort;
      sortKnop.setAttribute("aria-expanded", String(dichtSort));
      if (dichtSort) zetMenuVast(sortKnop, som);
      return;
    }

    /* Wat je met een bezorggebied kunt. Bewerken opent het venster — dat
       regelt het blok daarvoor; hier gaat alleen het menu dicht. */
    var zoneActie = e.target.closest("[data-zone-edit], [data-zone-del]");
    if (zoneActie) {
      sluitFilterMenus();
      if (zoneActie.hasAttribute("data-zone-del")) {
        var zoneRij = zoneActie.closest("tr");
        var zoneNaam = zoneNaamVan(zoneRij);
        zoneRij.remove();
        showToast("Zone " + zoneNaam + " deleted");
      }
      return;
    }

    var sortItem = e.target.closest(".sort__item");
    if (sortItem) {
      /* Alleen een sorteerkeuze blijft open en krijgt een vinkje. Elk ander
         menu-item is een actie; die regelt zijn eigen handler, en daarna
         hoort het menu dicht. */
      if (!sortItem.dataset.sort) { sluitFilterMenus(); return; }
      var groep = sortItem.dataset.sort;
      sortItem.closest(".sort__menu")
        .querySelectorAll('[data-sort="' + groep + '"]').forEach(function (i) {
          i.classList.remove("is-selected");
          i.setAttribute("aria-checked", "false");
        });
      sortItem.classList.add("is-selected");
      sortItem.setAttribute("aria-checked", "true");
      /* Op- en aflopend heet anders per veld: een naam loopt van A naar Z,
         een datum van nieuw naar oud. Het veld draagt die twee woorden. */
      pasSortering(sortItem.closest(".sort__menu"));
      if (groep === "field" && sortItem.dataset.dir) {
        var woorden = sortItem.dataset.dir.split("|");
        sortItem.closest(".sort__menu")
          .querySelectorAll('[data-sort="dir"] .sort__dirname').forEach(function (naam, i) {
            naam.textContent = woorden[i] || "";
          });
      }
      return;
    }

    /* Statusfilter openen en kiezen. */
    var sknop = e.target.closest(".sfilter__btn");
    if (sknop) {
      var sm = sknop.nextElementSibling;
      var dichtS = sm.hidden;
      sluitFilterMenus(dichtS ? sm : null);
      sm.hidden = !dichtS;
      sknop.setAttribute("aria-expanded", String(dichtS));
      return;
    }

    var sitem = e.target.closest(".sfilter__item");
    if (sitem) {
      var sf = sitem.closest(".sfilter");
      sf.querySelectorAll(".sfilter__item").forEach(function (i) {
        i.classList.remove("is-selected");
        i.setAttribute("aria-checked", "false");
      });
      sitem.classList.add("is-selected");
      sitem.setAttribute("aria-checked", "true");
      sf.querySelector(".sfilter__label").textContent = sitem.textContent.trim();
      sluitFilterMenus();
      pasPaneelFilter(sf.closest(".panel__head"));
      return;
    }

    var toevoegen = e.target.closest(".psearch__filter");
    if (toevoegen) {
      var m = toevoegen.nextElementSibling;
      /* Opnieuw vullen bij het openen: anders staat een filter dat je net hebt
         toegevoegd er nog steeds in. */
      vulFilterMenu(toevoegen.closest(".psearch"));
      var wasDicht = m.hidden;
      sluitFilterMenus(wasDicht ? m : null);
      m.hidden = !wasDicht;
      toevoegen.setAttribute("aria-expanded", String(wasDicht));
      if (wasDicht) zetMenuVast(toevoegen, m, true);
      return;
    }

    var keuze = e.target.closest(".fmenu__item");
    if (keuze) {
      var blok = keuze.closest(".psearch");
      var filter = leesFilters(blok).filter(function (f) { return f.naam === keuze.textContent; })[0];
      /* Nieuwste filter vooraan, zoals in het ontwerp. */
      var nieuw = chipVanFilter(filter);
      blok.querySelector(".psearch__filters").prepend(nieuw);
      sluitFilterMenus();
      /* Je koos net dit filter, dus je wilt zijn waarden zien: de chip komt
         open in plaats van dat je er nog eens op moet klikken. */
      nieuw.querySelector(".fchip__menu").hidden = false;
      nieuw.querySelector(".fchip__label").setAttribute("aria-expanded", "true");
      zetMenuVast(nieuw.querySelector(".fchip__label"), nieuw.querySelector(".fchip__menu"), true);
      syncClearAll(blok);
      pasPaneelFilter(blok.closest(".panel__head"));
      return;
    }

    /* Klik ergens anders sluit openstaande menu's. Het sorteermenu blijft
       staan zolang je erin klikt: waarop en hoe zijn twee keuzes. */
    if (!e.target.closest(".fchip__menu, .sort__menu")) sluitFilterMenus();
  });
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape") return;
    var veld = e.target.closest(".psearch");
    if (veld) sluitPaneelZoek(veld.closest(".panel__head"));
  });

  /* ---- Uitbetalingen exporteren -------------------------------------------
     Eerst de vraag van wanneer tot wanneer, dan pas het bestand. De velden zijn
     <input type="date">, dus de kiezer komt van het toestel zelf. Het bestand
     wordt hier uit de tabel opgebouwd; in productie levert de server de regels
     voor de gekozen periode. */
  var exportVenster = document.getElementById("export-dialog");

  if (exportVenster) {
    var vanaf = document.getElementById("export-from");
    var tot = document.getElementById("export-to");
    var fout = document.getElementById("export-error");
    var vorigeFocus = null;

    function openExport() {
      vorigeFocus = document.activeElement;
      exportVenster.hidden = false;
      fout.hidden = true;
      vanaf.focus();
    }
    function sluitExport() {
      exportVenster.hidden = true;
      sluitFilterMenus();
      if (vorigeFocus) vorigeFocus.focus();
    }

    /* Het menu achter de drie puntjes opent hetzelfde venster. */
    document.addEventListener("click", function (e) {
      if (e.target.closest("#export-csv")) openExport();
    });

    /* "2026-08-01" uit een datumveld, als lokale datum. */
    function veldDatum(s) {
      if (!s) return null;
      var d = s.split("-");
      return new Date(Number(d[0]), Number(d[1]) - 1, Number(d[2]));
    }

    /* "22 Aug 2026" is wat er in de tabel staat; hier wordt het een datum om
       mee te vergelijken. */
    var MAANDEN = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5,
                    Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 };
    function leesDatum(s) {
      var d = s.trim().split(/\s+/);
      if (d.length !== 3 || !(d[1] in MAANDEN)) return null;
      return new Date(Number(d[2]), MAANDEN[d[1]], Number(d[0]));
    }

    /* Een veld met een komma of een aanhalingsteken hoort tussen quotes. */
    function csvVeld(s) {
      s = String(s).replace(/\s+/g, " ").trim();
      return /[",;\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    }

    function maakCsv(van, naar) {
      var tabel = document.querySelector('[data-view="finance"] .panel--inset table');
      var regels = ['Payout,Date,Status,Amount'];
      [].slice.call(tabel.tBodies[0].rows).forEach(function (rij) {
        var datum = leesDatum(rij.cells[0].textContent);
        if (!datum || (van && datum < van) || (naar && datum > naar)) return;
        /* Het uitbetalingsnummer staat in het label van de link; in de kolom
           zelf zou het alleen ruimte kosten. */
        var link = rij.querySelector("a[aria-label]");
        var nummer = link ? (link.getAttribute("aria-label").match(/[0-9]{4}-P-[0-9]{4}/) || [""])[0] : "";
        regels.push([
          csvVeld(nummer),
          csvVeld(rij.cells[0].textContent),
          csvVeld(rij.cells[2].textContent),
          csvVeld(rij.cells[1].textContent.replace(/[^0-9,.-]/g, ""))
        ].join(","));
      });
      return regels.join("\r\n") + "\r\n";
    }

    exportVenster.addEventListener("click", function (e) {
      if (e.target.closest("[data-dialog-close]")) { sluitExport(); return; }
      if (!e.target.closest("#export-go")) return;

      /* Een omgekeerde periode levert een leeg bestand op; dat zeggen we
         liever hier dan na de download. */
      if (vanaf.value && tot.value && tot.value < vanaf.value) {
        fout.hidden = false;
        tot.focus();
        return;
      }

      /* Als datum uit een veld door new Date() gaat, leest hij dat als UTC,
         terwijl de datums in de tabel lokaal zijn. Dan valt de eerste dag van
         de periode er net buiten; vandaar met de hand. */
      var van = veldDatum(vanaf.value);
      var naar = veldDatum(tot.value);
      var csv = maakCsv(van, naar);
      var aantal = csv.trim().split("\n").length - 1;

      /* In productie haalt de server de regels op en zet hij het bestand klaar;
         hier komt het uit de tabel die je voor je hebt. */
      var url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
      var a = document.createElement("a");
      a.href = url;
      a.download = "payouts-" + (vanaf.value || "start") + "-to-" + (tot.value || "today") + ".csv";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);

      sluitExport();
      showToast(aantal + (aantal === 1 ? " payout exported" : " payouts exported"));
    });

    /* Typen ruimt de melding op: hij ging over de vorige poging. */
    exportVenster.addEventListener("input", function () { fout.hidden = true; });

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !exportVenster.hidden) sluitExport();
    });
  }

  /* ---- Een domein kopen ---------------------------------------------------
     De knop Buy staat bij een naam in de lijst; de afrekenpagina neemt die
     naam en die prijs over, zodat je niet naar iets anders kijkt dan waar je
     op klikte. De verlengdatum is een jaar later dan vandaag. */
  var koopPagina = document.querySelector('[data-set-sub="domain-checkout"]');

  if (koopPagina) {
    var koopNaam = document.getElementById("buy-domain");
    var koopVandaag = document.getElementById("buy-today");
    var koopVerleng = document.getElementById("buy-renew");
    var koopTotaal = document.getElementById("buy-total");
    var koopDatum = document.getElementById("buy-renew-date");
    var koopVandaagDatum = document.getElementById("buy-due-date");
    var koopWinkel = document.getElementById("buy-store");
    var koopFout = document.getElementById("buy-store-error");

    document.addEventListener("click", function (e) {
      var knop = e.target.closest('[data-sub="domain-checkout"]');
      if (!knop) return;

      var rij = knop.closest(".row");
      if (!rij) return;
      var naam = rij.querySelector(".row__title").textContent.trim();
      /* "€ 9,00 the first year, € 52,00 per year after that" — het eerste
         bedrag is wat je nu betaalt, het laatste wat de verlenging kost. */
      var bedragen = (rij.querySelector(".row__meta").textContent.match(/€\s?[\d.,]+/g) || []);
      var nu = bedragen[0] || "";
      var later = bedragen[bedragen.length - 1] || nu;

      koopNaam.textContent = naam;
      koopVandaag.textContent = nu;
      koopVerleng.textContent = later;
      koopTotaal.textContent = nu;

      /* Verlengen gebeurt over een jaar; die datum hoort er met zoveel woorden
         te staan, anders is "every year" een lege belofte. */
      var over = new Date();
      over.setFullYear(over.getFullYear() + 1);
      var maanden = ["January", "February", "March", "April", "May", "June",
                     "July", "August", "September", "October", "November", "December"];
      function schrijfDatum(d) {
        return d.getDate() + " " + maanden[d.getMonth()] + " " + d.getFullYear();
      }
      koopDatum.textContent = schrijfDatum(over);
      koopVandaagDatum.textContent = schrijfDatum(new Date());

      koopWinkel.classList.remove("input--error");
      koopFout.hidden = true;
      zetVerlengen();
    });

    /* Automatisch verlengen aan of uit verandert wat er te zien valt. Staat het
       aan, dan zijn er twee momenten: vandaag en over een jaar, met een lijntje
       ertussen. Staat het uit, dan is er alleen vandaag; de tijdlijn valt weg en
       bij de schakelaar staat tot wanneer het domein dan van jou is. */
    var koopAan = document.getElementById("buy-renew-on");
    var koopLijn = document.getElementById("buy-tline");
    var koopTot = document.getElementById("buy-expire");
    var koopTotDatum = document.getElementById("buy-expire-date");
    var koopNote = document.getElementById("buy-note");

    function zetVerlengen() {
      var aan = koopAan.checked;
      koopLijn.hidden = !aan;
      koopTot.hidden = aan;
      koopTotDatum.textContent = koopDatum.textContent;
      koopPagina.setAttribute("data-buy-renew", aan ? "aan" : "uit");
      koopNote.textContent = aan
        ? "This purchase is charged immediately and cannot be refunded. The domain is yours for a year and renews unless you turn that off."
        : "This purchase is charged immediately and cannot be refunded. The domain is yours for a year and stops after that unless you renew it yourself.";
    }

    koopAan.addEventListener("change", zetVerlengen);
    zetVerlengen();

    /* Zonder winkelnaam kan de registratie niet de deur uit. */
    var koopVervalt = "";
    var koopRij = null;

    document.getElementById("buy-go").addEventListener("click", function () {
      if (!koopWinkel.value.trim()) {
        koopWinkel.classList.add("input--error");
        koopFout.hidden = false;
        koopWinkel.focus();
        return;
      }

      var naam = koopNaam.textContent;
      var MAAND = ["January", "February", "March", "April", "May", "June",
                   "July", "August", "September", "October", "November", "December"];
      var over = new Date();
      over.setFullYear(over.getFullYear() + 1);
      koopVervalt = over.getDate() + " " + MAAND[over.getMonth()] + " " + over.getFullYear();

      document.getElementById("bought-domain").textContent = naam;
      document.getElementById("bought-price").textContent = koopTotaal.textContent + " EUR";
      document.querySelectorAll("[data-domain-expiry]").forEach(function (el) {
        el.textContent = koopVervalt;
      });
      document.getElementById("detail-view").href = "https://" + naam;

      /* Het domein staat meteen in de lijst, onder het primaire domein: gekocht
         is nog niet bereikbaar, dus Propagating. Opnieuw kopen vervangt de
         vorige regel. */
      var lijst = document.querySelector(".table--domains tbody");
      if (lijst) {
        if (koopRij) koopRij.remove();
        koopRij = document.createElement("tr");
        koopRij.className = "dom-child";
        koopRij.setAttribute("data-domain", "");
        koopRij.setAttribute("data-domain-ours", "");
        koopRij.innerHTML =
          '<td><span class="dom dom--sub"><svg class="icon dom__icon" aria-hidden="true">' +
          '<use href="#i-redirect"/></svg><span class="dom__name"></span></span></td>' +
          '<td><span class="badge badge--pending">Propagating</span></td><td></td>';
        koopRij.querySelector(".dom__name").textContent = naam;
        lijst.insertBefore(koopRij, lijst.rows[1] || null);
      }

      /* Afrekenen is klaar, dus die schermen mogen dicht: de bevestiging hangt
         aan de domeinpagina, niet aan de winkelwagen. */
      /* De winkelnaam hierboven zette de opslaan-balk aan; die hoort niet bij
         een aankoop die al gedaan is. */
      hideSavebar();
      while (backFromSub()) { /* tot we weer op de domeinpagina staan */ }
      openSetSub("domain-bought", naam, "");
      showToast(naam + " purchased");
    });

    /* Van de bevestiging naar het domein zelf: dat is één stap opzij, geen
       stap dieper, dus eerst terug en dan de andere pagina open. */
    document.getElementById("bought-status").addEventListener("click", function () {
      backFromSub();
      var potlood = document.querySelector(".table--domains tr[data-domain-ours] [data-domain-dns]");
      if (potlood) potlood.click();
    });

    /* Deze twee schakelaars gelden meteen: een melding, geen opslaan-balk. */
    document.getElementById("domain-renew").addEventListener("change", function () {
      hideSavebar();
      showToast(this.checked ? "This domain renews every year"
                             : "Auto-renew is off. Your domain expires on " + koopVervalt);
    });

    document.getElementById("domain-whois").addEventListener("change", function () {
      hideSavebar();
      showToast(this.checked ? "Your contact details stay private"
                             : "Your contact details are public in the WHOIS register");
    });

    koopWinkel.addEventListener("input", function () {
      koopWinkel.classList.remove("input--error");
      koopFout.hidden = true;
    });
  }

  /* ---- Marketing-formulieren --------------------------------------------- */
  /* Codes zonder 0/O/1/I/L: die worden aan de balie stelselmatig verkeerd
     overgeschreven. */
  var CODE_TEKENS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

  function codeBlok(lengte, teller) {
    var uit = "";
    for (var i = 0; i < lengte; i++) uit += CODE_TEKENS[(teller * 7 + i * 13 + uit.length * 3) % CODE_TEKENS.length];
    return uit;
  }

  var codeTeller = 0;

  /* ---- Korting aanmaken ---------------------------------------------------
     Het scherm is voor alle vier de soorten hetzelfde; de keuze uit het
     venster zet alleen welke kaarten erbij horen. Verder staat hier wat de
     ene keuze met de andere doet: een code of vanzelf, een drempelbedrag,
     een maximum aantal keren en een einddatum. */
  var discView = document.querySelector('[data-view="discount-new"]');

  if (discView) {
    var discUnit  = document.getElementById("disc-unit");


    /* Welke soort het is staat in de kaarten die erbij horen en in de kop
       van de waardekaart; verder is het scherm voor alle vier hetzelfde. */
    function zetDiscSoort(soort) {
      discView.dataset.discType = soort;
      /* De lijst draagt twee lijstjes: free en half horen bij een
         weggevertje, percentage en bedrag bij de andere soorten. Je ziet er
         altijd maar een paar; wat je erbij krijgt hoort niet thuis bij een
         korting op de kaart, en andersom. */
      /* Een cadeau hoort bij dezelfde familie als 1+1: wat de klant krijgt
         is gratis of half, nooit een percentage. */
      var weggevertje = soort === "bxgy" || soort === "gift";
      discView.querySelectorAll("#disc-kind option").forEach(function (optie) {
        optie.hidden = (optie.dataset.voor === "bxgy") !== weggevertje;
      });
      if (weggevertje) zetWaardeSoort("free");
      else if (zonderGetal()) zetWaardeSoort("pct");
      zetGratis();
      /* De keuzelijst staat er bij gerechten niet; dan moet de waarde er ook
         niet in euros achterblijven van een vorige keer. */
      if (soort === "products") zetWaardeSoort("pct");
      /* De dagenkaart staat er bij een voucher niet, dus mag er ook geen
         dinsdag in blijven staan van een vorige keer: dan zou het scherm
         de hele week beloven en de korting maar een dag gelden. */
      if (soort === "order") discDagenLeeg();
      document.querySelector('label[for="disc-code"]').textContent = soort === "order" ? "Voucher code" : "Discount code";
      document.getElementById("disc-code-hint").textContent = soort === "order"
        ? "Customers enter this code at checkout. It takes money off their whole order."
        : "Customers must enter this code at checkout.";
    }

    /* Code of vanzelf, met de strook bovenin die meewijst. */
    function zetDiscMethode(stand) {
      discView.dataset.discMethod = stand;
      discView.querySelectorAll("[data-method]").forEach(function (knop) {
        knop.classList.toggle("is-active", knop.dataset.method === stand);
      });
    }

    document.addEventListener("click", function (e) {
      var keuze = e.target.closest("#disctype-dialog [data-disc-type]");
      if (!keuze) return;
      discVullen = true;
      var soort = keuze.dataset.discType;
      zetDiscSoort(soort);
      /* Alleen een voucher werkt met een code; de rest gaat vanzelf. */
      zetDiscMethode(soort === "order" ? "code" : "auto");
      /* Een nieuwe korting begint leeg, niet met wat je de vorige keer koos. */
      wisAlleGekozen();
      discApplies.value = "products";
      zetAppliesWoorden();
      /* Op de menukaart geldt een productkorting voor iedereen. */
      /* Voor wie hij geldt kies je alleen bij een voucher. */
      if (soort !== "order") {
        var wie = document.getElementById("disc-who");
        if (wie.selectedIndex !== 0) { wie.selectedIndex = 0; wie.dispatchEvent(new Event("change", { bubbles: true })); }
      }
      if (soort === "products") {
        var geen = discView.querySelector('input[name="disc-min"][value="none"]');
        if (!geen.checked) { geen.checked = true; geen.dispatchEvent(new Event("change", { bubbles: true })); }
        ["disc-cap", "disc-once"].forEach(function (id) {
          var vink = document.getElementById(id);
          if (vink.checked) { vink.checked = false; vink.dispatchEvent(new Event("change", { bubbles: true })); }
        });
      }
      discBewaar.textContent = "Create discount";
      discBewaar.dataset.created = "Discount created";
      /* Een nieuwe korting begint leeg: een getal dat er al staat lees je als
         een voorstel, en dan bewaar je het zonder erover na te denken. */
      discWaardeVeld.value = "";
      zetStapKnoppen();
      /* En een afspraak begint bij een voor een, niet bij wat je de vorige
         keer afsprak. */
      document.getElementById("disc-buyqty").value = "1";
      document.getElementById("disc-buyamount").value = "";
      document.getElementById("disc-buyscope").value = "some";
      document.getElementById("disc-giftqty").value = "1";
      zetKoopSoort(keuze.dataset.discBuys || "qty");
      zetKoopBereik();
      discDagenLeeg();
      discRij = null;
      zetDiscActies(null);
      discTitel.value = "";
      discCode.value = "";
      /* Een korting gaat in vanaf nu tenzij je iets anders kiest; een leeg
         datumveld zegt niet wanneer hij begint. */
      var nu = new Date();
      var twee = function (n) { return ("0" + n).slice(-2); };
      document.getElementById("disc-start").value =
        nu.getFullYear() + "-" + twee(nu.getMonth() + 1) + "-" + twee(nu.getDate());
      document.getElementById("disc-starttime").value = twee(nu.getHours()) + ":" + twee(nu.getMinutes());
      schedAlle();
      discKlaarMetVullen();
    });

    /* ---- Wanneer een korting loopt ------------------------------------
       Een datum en een tijd zijn samen een moment, dus staat er een knop
       die dat moment zegt. Erachter zitten nog steeds gewone velden: de
       kalender vult ze, en wie liever typt kan dat nog.

       Twee kiezers op het scherm, begin en eind, allebei hetzelfde ding.
       Daarom hangt alles aan het omhulsel en niet aan een id. */
    var SCHED_MAAND = ["January", "February", "March", "April", "May", "June",
      "July", "August", "September", "October", "November", "December"];
    var SCHED_WEEKDAG = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

    /* Waar de klok van de gast staat. Een korting die om acht uur ingaat
       moet voor hem om acht uur ingaan, dus hoort het erbij te staan. */
    function schedZone() {
      var min = -new Date().getTimezoneOffset();
      var uur = Math.floor(Math.abs(min) / 60), rest = Math.abs(min) % 60;
      return "GMT" + (min < 0 ? "-" : "+") + uur + (rest ? ":" + ("0" + rest).slice(-2) : "");
    }

    function schedBeginVak() {
      return document.getElementById("disc-start").closest("[data-sched]");
    }

    function schedLees(wrap) {
      var d = wrap.querySelector("[data-sched-date]").value;
      if (!d) return null;
      var s = d.split("-");
      return new Date(+s[0], +s[1] - 1, +s[2]);
    }

    function schedSchrijf(wrap, datum) {
      var twee = function (n) { return ("0" + n).slice(-2); };
      wrap.querySelector("[data-sched-date]").value =
        datum.getFullYear() + "-" + twee(datum.getMonth() + 1) + "-" + twee(datum.getDate());
    }

    /* De knop zegt het in de taal van het toestel, net als de velden eronder:
       anders staat er 8:38 PM op de knop en 20:38 in het veld. */
    function schedTekst(wrap) {
      var datum = schedLees(wrap);
      if (!datum) return "Pick a date";
      var tijd = wrap.querySelector("[data-sched-time]").value;
      /* De maand in het Engels, net als de rest van het scherm; de klok in
         de taal van het toestel, want het veld eronder is die van de browser
         en moet hetzelfde zeggen. */
      var kort = datum.toLocaleDateString("en-US", { month: "short", day: "numeric" });
      if (!tijd) return kort;
      var t = tijd.split(":");
      datum.setHours(+t[0], +t[1]);
      return kort + " at " + datum.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
    }

    function schedKalender(wrap) {
      var vak = wrap.querySelector("[data-sched-cal]");
      var gekozen = schedLees(wrap);
      var toon = wrap.schedToon || gekozen || new Date();
      wrap.schedToon = toon;
      var jaar = toon.getFullYear(), mnd = toon.getMonth();
      wrap.querySelector("[data-sched-month]").textContent = SCHED_MAAND[mnd] + " " + jaar;

      var raster = document.createElement("div");
      raster.className = "dcal__grid";
      SCHED_WEEKDAG.forEach(function (naam) {
        var cel = document.createElement("span");
        cel.className = "dcal__wd";
        cel.textContent = naam;
        raster.appendChild(cel);
      });
      for (var leeg = 0, start = new Date(jaar, mnd, 1).getDay(); leeg < start; leeg++) {
        raster.appendChild(document.createElement("span"));
      }
      /* Een einddatum voor de begindatum is geen looptijd. De begindag staat
         er wel in, als ring: hij is niet gekozen, hij is waar het begint. */
      var vanaf = wrap.hasAttribute("data-sched-eind") ? schedLees(schedBeginVak()) : null;
      var dagen = new Date(jaar, mnd + 1, 0).getDate();
      for (var d = 1; d <= dagen; d++) {
        var dag = new Date(jaar, mnd, d);
        var knop = document.createElement("button");
        knop.type = "button";
        knop.className = "dcal__day";
        knop.textContent = String(d);
        knop.dataset.schedDag = d;
        if (vanaf && dag < new Date(vanaf.getFullYear(), vanaf.getMonth(), vanaf.getDate())) knop.disabled = true;
        if (vanaf && vanaf.getFullYear() === jaar && vanaf.getMonth() === mnd && vanaf.getDate() === d) {
          knop.classList.add("is-start");
        }
        if (gekozen && gekozen.getFullYear() === jaar && gekozen.getMonth() === mnd && gekozen.getDate() === d) {
          knop.classList.add("is-end");
          knop.setAttribute("aria-current", "date");
        }
        raster.appendChild(knop);
      }
      vak.innerHTML = "";
      vak.appendChild(raster);
    }

    function schedZet(wrap) {
      wrap.querySelector("[data-sched-text]").textContent = schedTekst(wrap);
      wrap.querySelectorAll("[data-sched-zone]").forEach(function (z) { z.textContent = schedZone(); });
      if (!wrap.querySelector(".sched__panel").hidden) schedKalender(wrap);
    }

    /* Een leeg veld zegt niet wanneer de korting begint. Staat er niets, dan
       staat hij op nu -- hetzelfde als bij een nieuwe. */
    function schedVulLeeg() {
      var nu = new Date();
      var twee = function (n) { return ("0" + n).slice(-2); };
      var start = document.getElementById("disc-start");
      if (!start.value) schedSchrijf(start.closest("[data-sched]"), nu);
      if (discView.dataset.discEnd !== "on") {
        document.getElementById("disc-end").value = "";
      }
      var tijd = document.getElementById("disc-starttime");
      if (!tijd.value) tijd.value = twee(nu.getHours()) + ":" + twee(nu.getMinutes());
    }

    function schedAlle() {
      schedVulLeeg();
      schedStaand();
      document.querySelectorAll("[data-sched]").forEach(function (wrap) {
        wrap.schedToon = null;
        schedZet(wrap);
      });
    }

    /* Onderaan een formulier is onder de knop geen plek meer. Dan klapt hij
       omhoog, strak boven de knop -- niet boven het hele blok, want het
       opschrift hoort daar niet tussen. Past hij boven ook niet, dan blijft
       hij waar hij was: half in beeld is nog altijd beter dan helemaal
       erbuiten. */
    function schedRichting(wrap) {
      var paneel = wrap.querySelector(".sched__panel");
      var knop = wrap.querySelector("[data-sched-btn]");
      paneel.style.top = paneel.style.bottom = "";
      var vak = paneel.getBoundingClientRect();
      var ruimteBoven = knop.getBoundingClientRect().top;
      if (vak.bottom <= window.innerHeight - 8) return;
      if (ruimteBoven < vak.height + 14) return;
      paneel.style.top = "auto";
      paneel.style.bottom = (wrap.offsetHeight - knop.offsetTop + 6) + "px";
    }

    /* Op een aanraakscherm nemen we de kiezer van het toestel: die kent het
       wiel, de taal en de klok van de gebruiker al. Dan is er niets op te
       klappen -- de twee velden staan gewoon in de kaart. */
    var schedAanraak = window.matchMedia("(pointer: coarse)");

    function schedStaand() {
      document.querySelectorAll("[data-sched] .sched__panel").forEach(function (paneel) {
        /* Verbergen gaat met het kenmerk, en dat wint het van elke stijl.
           Dus blijft het er op aanraken gewoon af. */
        paneel.hidden = !schedAanraak.matches;
        paneel.style.top = paneel.style.bottom = "";
      });
    }
    schedAanraak.addEventListener("change", schedStaand);

    /* ---- Een tijd aanwijzen in plaats van typen ------------------------
       Op een aanraakscherm staat het wiel van het toestel al klaar en is
       dit alleen maar in de weg. Op een muisscherm niet: daar moet je vier
       cijfers raken in een veld dat per cijfer verspringt. Dus een rooster
       van halve uren om aan te wijzen, en typen blijft gewoon werken.

       Middernacht en een minuut voor middernacht staan er met hun bedoeling
       erbij: 12:00 AM zegt niet of je de dag begint of eindigt. */
    var TIJDEN = (function () {
      var rij = [];
      for (var m = 0; m < 24 * 60; m += 30) rij.push(m);
      rij.push(23 * 60 + 59);
      return rij;
    })();

    function tijdWaarde(min) {
      var twee = function (n) { return ("0" + n).slice(-2); };
      return twee(Math.floor(min / 60)) + ":" + twee(min % 60);
    }

    /* In de klok van het toestel, net als de knop erboven: anders staat er
       6:30 PM in de lijst en 18:30 in het veld. */
    function tijdTekst(min) {
      var d = new Date(2000, 0, 1, Math.floor(min / 60), min % 60);
      var klok = d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
      if (min === 0) return klok + " (start of day)";
      if (min === 23 * 60 + 59) return klok + " (end of day)";
      return klok;
    }

    function tijdLijstVul(lijst, waarde) {
      lijst.textContent = "";
      TIJDEN.forEach(function (min) {
        var optie = document.createElement("li");
        optie.setAttribute("role", "option");
        optie.dataset.tijd = tijdWaarde(min);
        optie.textContent = tijdTekst(min);
        optie.setAttribute("aria-selected", String(optie.dataset.tijd === waarde));
        lijst.appendChild(optie);
      });
    }

    function tijdLijstVan(veld) { return veld.parentNode.querySelector("[data-timelist]"); }

    function tijdLijstDicht(lijst) {
      if (!lijst || lijst.hidden) return;
      lijst.hidden = true;
      var veld = lijst.parentNode.querySelector("[data-sched-time]");
      if (veld) veld.setAttribute("aria-expanded", "false");
    }

    function tijdAlleDicht() {
      document.querySelectorAll("[data-timelist]").forEach(tijdLijstDicht);
    }

    function tijdLijstOpen(veld) {
      if (schedAanraak.matches) return;
      var lijst = tijdLijstVan(veld);
      if (!lijst || !lijst.hidden) return;
      tijdAlleDicht();
      tijdLijstVul(lijst, veld.value);
      lijst.hidden = false;
      veld.setAttribute("aria-expanded", "true");
      /* Links uitlijnen op de tijd zelf, niet op de rand van het veld: het
         tekentje ervoor staat er al, en de lijst hoort onder wat hij
         vervangt te hangen. */
      lijst.style.left = veld.offsetLeft + "px";
      /* Eerst waar hij komt en hoe hoog hij wordt, dan pas naar de juiste
         regel schuiven: schuiven rekent met de hoogte, en die staat hier
         nog niet vast. */
      tijdRichting(lijst, veld);
      /* Beginnen waar je staat: anders moet je vanaf middernacht naar
         beneden scrollen om te zien wat er nu is gekozen. In beeld zetten
         is genoeg -- aankleuren niet, dat is wat je komt veranderen. */
      var nu = tijdDichtstbij(lijst, veld.value);
      if (nu) lijst.scrollTop = nu.offsetTop - lijst.clientHeight / 2 + nu.offsetHeight / 2;
    }

    /* Zo lang als er plek is. Acht en veertig regels door een kiertje van
       vijf is schuiven tot je het hebt; is er een half scherm vrij, dan mag
       dat half scherm gebruikt worden.

       Onder het veld als het daar past, anders erboven, en anders de kant
       waar de meeste ruimte is. De hoogte volgt die keuze, met een bodem van
       vijf regels zodat er altijd iets te kiezen valt. */
    var TIJDLIJST_HOOG = 420;
    var TIJDLIJST_LAAG = 160;

    function tijdRichting(lijst, veld) {
      lijst.style.top = lijst.style.bottom = lijst.style.maxHeight = "";
      var vv = veld.getBoundingClientRect();
      var marge = 12;
      var onder = window.innerHeight - vv.bottom - 4 - marge;
      var boven = vv.top - 4 - marge;
      var vol = Math.min(lijst.scrollHeight + 8, TIJDLIJST_HOOG);
      var omlaag = onder >= vol || onder >= boven;
      var ruimte = Math.max(TIJDLIJST_LAAG, Math.min(TIJDLIJST_HOOG, omlaag ? onder : boven));
      lijst.style.maxHeight = ruimte + "px";
      if (omlaag) return;
      lijst.style.top = "auto";
      lijst.style.bottom = "calc(100% + 4px)";
    }

    /* Wie 18:20 typt staat tussen twee regels in; dan die ervoor. */
    function tijdDichtstbij(lijst, waarde) {
      if (!waarde) return lijst.firstChild;
      var deel = waarde.split(":");
      var min = (+deel[0]) * 60 + (+deel[1]);
      var beste = null;
      [].forEach.call(lijst.children, function (optie) {
        var d = optie.dataset.tijd.split(":");
        if ((+d[0]) * 60 + (+d[1]) <= min) beste = optie;
      });
      return beste || lijst.firstChild;
    }

    function tijdKies(veld, waarde) {
      veld.value = waarde;
      tijdLijstDicht(tijdLijstVan(veld));
      /* Alsof je het had getypt: de knop erboven en de balk in de kop
         horen het op dezelfde manier. */
      veld.dispatchEvent(new Event("input", { bubbles: true }));
      veld.dispatchEvent(new Event("change", { bubbles: true }));
    }

    document.addEventListener("pointerdown", function (e) {
      var veld = e.target.closest("[data-sched-time]");
      if (veld) { tijdLijstOpen(veld); return; }
      if (!e.target.closest("[data-timelist]")) tijdAlleDicht();
    });

    document.addEventListener("click", function (e) {
      var optie = e.target.closest("[data-timelist] [role='option']");
      if (!optie) return;
      var veld = optie.closest(".sched__field").querySelector("[data-sched-time]");
      tijdKies(veld, optie.dataset.tijd);
    });

    /* Met de pijltjes door de lijst, Enter om te nemen, Escape om hem weg te
       doen zonder iets te kiezen. Staat de lijst dicht, dan doet het veld
       wat het altijd deed. */
    document.addEventListener("keydown", function (e) {
      var veld = e.target.closest && e.target.closest("[data-sched-time]");
      if (!veld) return;
      var lijst = tijdLijstVan(veld);
      if (!lijst) return;
      if (e.key === "Escape" && !lijst.hidden) {
        /* Niet stopPropagation maar stopImmediatePropagation: de regel die
           het hele paneel dichtdoet hangt ook aan het document, en die zou
           anders alsnog aan de beurt komen. Escape doet een ding tegelijk. */
        e.stopImmediatePropagation();
        tijdLijstDicht(lijst);
        return;
      }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp" && e.key !== "Enter") return;
      if (lijst.hidden) {
        if (e.key === "Enter") return;
        e.preventDefault();
        tijdLijstOpen(veld);
        return;
      }
      var actief = lijst.querySelector(".is-actief");
      if (e.key === "Enter") {
        if (!actief) return;
        e.preventDefault();
        tijdKies(veld, actief.dataset.tijd);
        return;
      }
      e.preventDefault();
      /* Zonder markering begint de eerste pijl bij de tijd die er staat:
         springen naar middernacht zou je kwijtmaken waar je was. */
      var volgende = !actief ? tijdDichtstbij(lijst, veld.value)
        : (e.key === "ArrowDown" ? actief.nextSibling : actief.previousSibling);
      if (!volgende) return;
      if (actief) actief.classList.remove("is-actief");
      volgende.classList.add("is-actief");
      /* Alleen schuiven als hij buiten beeld valt, anders springt de lijst
         bij elke toets. */
      var boven = volgende.offsetTop, onder = boven + volgende.offsetHeight;
      if (boven < lijst.scrollTop) lijst.scrollTop = boven;
      else if (onder > lijst.scrollTop + lijst.clientHeight) lijst.scrollTop = onder - lijst.clientHeight;
    });

    /* Klapt het hele paneel dicht, dan hoort de lijst niet open te blijven
       hangen boven iets wat er niet meer is. */
    schedAanraak.addEventListener("change", tijdAlleDicht);

    function schedOpen(wrap, open) {
      if (schedAanraak.matches) return;
      /* Er kan er maar een open staan: twee kalenders naast elkaar zegt niet
         welke je aan het kiezen bent. */
      document.querySelectorAll("[data-sched]").forEach(function (ander) {
        if (ander === wrap) return;
        ander.querySelector(".sched__panel").hidden = true;
        ander.querySelector("[data-sched-btn]").setAttribute("aria-expanded", "false");
      });
      if (!open) wrap.querySelectorAll("[data-timelist]").forEach(tijdLijstDicht);
      wrap.querySelector(".sched__panel").hidden = !open;
      wrap.querySelector("[data-sched-btn]").setAttribute("aria-expanded", String(open));
      if (open) { wrap.schedToon = schedLees(wrap); schedKalender(wrap); schedRichting(wrap); }
    }

    document.addEventListener("click", function (e) {
      var wrap = e.target.closest("[data-sched]");
      if (!wrap) {
        document.querySelectorAll("[data-sched]").forEach(function (w) { schedOpen(w, false); });
        return;
      }
      var knop = e.target.closest("[data-sched-btn]");
      if (knop) { schedOpen(wrap, wrap.querySelector(".sched__panel").hidden); return; }
      var nav = e.target.closest("[data-sched-nav]");
      if (nav) {
        var toon = wrap.schedToon || schedLees(wrap) || new Date();
        wrap.schedToon = new Date(toon.getFullYear(), toon.getMonth() + (+nav.dataset.schedNav), 1);
        schedKalender(wrap);
        return;
      }
      var dag = e.target.closest("[data-sched-dag]");
      if (dag) {
        var m = wrap.schedToon;
        schedSchrijf(wrap, new Date(m.getFullYear(), m.getMonth(), +dag.dataset.schedDag));
        schedZet(wrap);
        return;
      }
      /* Weghalen laat de korting weer doorlopen: het eindvak gaat dicht en de
         knop die er een bij zet staat er weer. */
      if (e.target.closest("[data-sched-clear]")) {
        wrap.querySelector("[data-sched-date]").value = "";
        schedOpen(wrap, false);
        discView.dataset.discEnd = "off";
      }
    });

    /* Een korting loopt door tot je zegt tot wanneer. De eerste dag die je
       mag kiezen is de dag waarop hij begint, dus daar staat hij op. */
    document.addEventListener("click", function (e) {
      if (!e.target.closest("[data-sched-add]")) return;
      var eindVak = document.querySelector("[data-sched-eind]");
      discView.dataset.discEnd = "on";
      var begin = schedLees(schedBeginVak()) || new Date();
      schedSchrijf(eindVak, begin);
      schedZet(eindVak);
      schedOpen(eindVak, true);
    });

    /* Zelf typen mag ook; dan volgt de kalender het veld. */
    document.addEventListener("input", function (e) {
      var wrap = e.target.closest("[data-sched]");
      if (!wrap || !e.target.matches("[data-sched-date], [data-sched-time]")) return;
      if (e.target.matches("[data-sched-date]")) wrap.schedToon = schedLees(wrap);
      schedZet(wrap);
    });

    document.addEventListener("keydown", function (e) {
      if (e.key !== "Escape") return;
      var wrap = e.target.closest("[data-sched]");
      if (!wrap) return;
      schedOpen(wrap, false);
      wrap.querySelector("[data-sched-btn]").focus();
    });

    schedAlle();


    discView.addEventListener("click", function (e) {
      var knop = e.target.closest("[data-method]");
      if (knop) discView.dataset.discMethod = knop.dataset.method;
    });

    /* ---- Kiezen waarop de korting slaat --------------------------------
       Typen in het zoekveld opent het venster met diezelfde letters erin;
       zo hoef je niet twee keer te beginnen. Wat je aantikt en toevoegt
       komt onder het zoekveld te staan, met een kruisje om het weer weg te
       halen. */
    var pickVenster = document.getElementById("pick-dialog");
    var pickZoek    = document.getElementById("pick-search");
    var pickLijst   = document.getElementById("pick-list");
    var pickTitel   = document.getElementById("pick-title");
    var pickTel     = document.getElementById("pick-count");
    var pickAdd     = document.getElementById("pick-add");
    var pickKolom   = document.getElementById("pick-col");
    var pickKolom2  = document.getElementById("pick-col2");
    var pickBij     = document.getElementById("pick-by");
    var pickBewerkt = false;
    var pickKop     = document.querySelector(".pick__head");
    var pickZoekblok = pickKop.querySelector(".psearch");
    /* Het kiesvenster bedient meer dan een plek. Bij een productkorting kies
       je waar hij op slaat; bij Buy X get Y wat de klant koopt en wat hij
       daarvoor krijgt. Elke plek is dezelfde drie dingen bij elkaar -- een
       keuze tussen producten en categorieen, een zoekveld met Browse, en het
       lijstje eronder -- dus ze lopen alle drie langs dezelfde weg. Het
       venster onthoudt voor welke het openstaat. */
    var PICKVAKKEN = {};
    discView.querySelectorAll("[data-pickset]").forEach(function (vak) {
      PICKVAKKEN[vak.dataset.pickset] = {
        naam:  vak.dataset.pickset,
        zoek:  vak.querySelector("[data-pick-search]"),
        lijst: vak.querySelector("[data-pick-picked]")
      };
    });
    var pickActief = PICKVAKKEN.target;

    function pickVanuit(el) {
      var vak = el.closest("[data-pickset]");
      return vak ? PICKVAKKEN[vak.dataset.pickset] : PICKVAKKEN.target;
    }

    /* De namen die in een vak staan, in de volgorde waarin je ze koos. */
    function pickNamen(vak) {
      return [].map.call(vak.lijst.querySelectorAll(".picked__row"), function (r) { return r.dataset.naam; });
    }

    /* Dezelfde menukaart als op de productenpagina: dezelfde gerechten, in
       dezelfde categorieen, met dezelfde stand erachter. Kies je hier iets
       uit, dan kies je uit wat je daar ziet staan -- twee lijsten die uit
       elkaar lopen zijn erger dan een lange. */
    var PICK_KAART = [
      { naam: "Protein Beverages", items: [
        { naam: "Pistachio Velvet Latte", meta: "€ 4,50", stand: "Active" },
        { naam: "White Chocolate", meta: "€ 3,80", stand: "Draft" },
        { naam: "Green Special", meta: "€ 4,20", stand: "Paused" },
        { naam: "Iced Protein Matcha", meta: "€ 4,80", stand: "Active" },
        { naam: "Vanille Protein Matcha", meta: "€ 4,80", stand: "Active" }
      ] },
      { naam: "Sandwiches", items: [
        { naam: "Mozarella Sandwich", meta: "€ 5,90", stand: "Active" },
        { naam: "Mozzarella Sandwich with Pesto", meta: "€ 6,20", stand: "Active" },
        { naam: "Tomato & Mozzarella Sandwich with bacon and more", meta: "€ 7,40", stand: "Active" },
        { naam: "Chicken Sandwich", meta: "€ 6,50", stand: "Active" }
      ] },
      { naam: "Hot Coffee", items: [
        { naam: "Cappuccino", meta: "€ 3,20", stand: "Active" },
        { naam: "Flat White", meta: "€ 3,40", stand: "Active" }
      ] },
      { naam: "Cold Coffee", items: [
        { naam: "Iced Latte", meta: "€ 3,60", stand: "Active" },
        { naam: "Cold Brew", meta: "€ 3,90", stand: "Draft" }
      ] }
    ];

    var PICK_PRODUCTEN = PICK_KAART.reduce(function (alles, groep) {
      return alles.concat(groep.items);
    }, []);

    var PICK_CATEGORIEEN = PICK_KAART.map(function (groep) {
      return { naam: groep.naam, meta: groep.items.length + " products" };
    });

    /* Een naam komt maar op een plek voor, dus hij zegt zelf al of hij een
       gerecht is of een categorie. Dat scheelt het overal meedragen. */
    function pickSoortVan(naam) {
      return PICK_CATEGORIEEN.some(function (c) { return c.naam === naam; }) ? "category" : "product";
    }

    function pickItemVan(naam) {
      var bron = pickSoortVan(naam) === "category" ? PICK_CATEGORIEEN : PICK_PRODUCTEN;
      return bron.filter(function (r) { return r.naam === naam; })[0] || { naam: naam, meta: "" };
    }

    /* Waar het venster uit laat kiezen: alles door elkaar, of een categorie
       eruit. De lijst volgt de menukaart, dus een nieuwe categorie staat er
       vanzelf in. */
    PICK_KAART.forEach(function (groep) {
      var keuze = document.createElement("option");
      keuze.value = groep.naam;
      keuze.textContent = groep.naam;
      pickBij.appendChild(keuze);
    });

    function pickModus() { return pickBij.value; }

    var discApplies = document.getElementById("disc-applies");

    /* Gerechten of hele categorieen. Alleen het doelvak van Amount off
       products volgt die keuze: bij Buy X get Y mag je ze juist door elkaar
       aanwijzen, dus daar blijft de lijst gemengd. */
    function pickSoort() {
      /* Het koopvak van een Buy X get Y heeft sinds kort zijn eigen keuze,
         dus volgt het die en niet de gemengde lijst. */
      if (pickActief === PICKVAKKEN.buys) {
        return discView.dataset.discBuys !== "amount" &&
          document.getElementById("disc-buyscope").value === "categories"
          ? "categories" : "products";
      }
      /* Een cadeau is een gerecht, geen categorie: een gratis categorie
         bestaat niet, en de keuze aanbieden zou beloven dat het kan. */
      if (pickActief === PICKVAKKEN.gift) return "products";
      if (pickActief !== PICKVAKKEN.target) return "mixed";
      if (discView.dataset.discType !== "products") return "mixed";
      return discApplies.value === "categories" ? "categories" : "products";
    }

    /* Een woord voor waar je uit kiest, enkelvoud en meervoud. */
    function pickWoord(aantal) {
      var soort = pickSoort();
      if (soort === "categories") return aantal === 1 ? "category" : "categories";
      if (soort === "products") return aantal === 1 ? "product" : "products";
      return aantal === 1 ? "item" : "items";
    }

    function pickRegel(r, klas) {
      var li = document.createElement("li");
      li.className = klas;
      li.dataset.naam = r.naam;
      li.dataset.meta = r.meta;
      return li;
    }

    function pickTeken(vorm) {
      var teken = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      teken.setAttribute("class", "icon");
      teken.setAttribute("aria-hidden", "true");
      var gebruik = document.createElementNS("http://www.w3.org/2000/svg", "use");
      gebruik.setAttribute("href", "#" + vorm);
      teken.appendChild(gebruik);
      return teken;
    }

    function pickVakje(klas, vorm) {
      var vak = document.createElement("span");
      vak.className = "prod__thumb " + klas;
      vak.appendChild(pickTeken(vorm));
      return vak;
    }

    function pickDuim(klas) { return pickVakje(klas, "i-image"); }

    /* Een regel om aan te vinken. Hij draagt ook de klasse prod, zodat het
       zoeken en filteren van de productenpagina er net zo goed op werkt. */
    function pickItem(r) {
      var li = pickRegel(r, "pickrow prod");
      if (r.stand) li.dataset.filter = r.stand;
      var vink = document.createElement("label");
      vink.className = "pickrow__pick";
      var vak = document.createElement("input");
      vak.type = "checkbox";
      var naam = document.createElement("span");
      naam.className = "sr-only";
      naam.textContent = r.naam;
      vink.appendChild(vak);
      vink.appendChild(naam);
      var titel = document.createElement("span");
      titel.className = "pickrow__name";
      titel.textContent = r.naam;
      var meta = document.createElement("span");
      meta.className = "pickrow__meta";
      meta.textContent = r.meta;
      li.appendChild(vink);
      /* Tussen de gerechten door moet je een categorie kunnen herkennen; het
         teken zegt het, de naam alleen niet. */
      li.appendChild(pickSoortVan(r.naam) === "category"
        ? pickVakje("pickrow__thumb", "i-categories")
        : pickDuim("pickrow__thumb"));
      li.appendChild(titel);
      li.appendChild(meta);
      return li;
    }

    /* Een categorie met zijn gerechten eronder, dicht- en open te klappen,
       precies zoals op de productenpagina. */
    function pickGroep(naam, items) {
      var groep = document.createElement("div");
      groep.className = "group is-open";
      if (!naam) groep.classList.add("group--kaal");
      var kop = document.createElement("button");
      kop.className = "group__head";
      kop.type = "button";
      kop.setAttribute("aria-expanded", "true");
      kop.appendChild(pickTeken("i-chevron-right"));
      kop.firstChild.setAttribute("class", "icon group__caret");
      var naamVak = document.createElement("span");
      naamVak.className = "group__name";
      naamVak.textContent = naam || "";
      var telVak = document.createElement("span");
      telVak.className = "group__count";
      telVak.textContent = items.length + " product" + (items.length === 1 ? "" : "s");
      kop.appendChild(naamVak);
      kop.appendChild(telVak);
      var paneel = document.createElement("div");
      paneel.className = "group__panel";
      var lijst = document.createElement("ul");
      lijst.className = "group__list";
      items.forEach(function (r) { lijst.appendChild(pickItem(r)); });
      paneel.appendChild(lijst);
      groep.appendChild(kop);
      groep.appendChild(paneel);
      return groep;
    }

    function pickVul() {
      var modus = pickModus();
      pickLijst.textContent = "";
      var soort = pickSoort();
      if (soort === "categories") {
        /* Alleen de categorieen; de keuze erboven is dan weg, want daarmee
           zou je filteren op waar je al uit kiest. */
        pickLijst.appendChild(pickGroep("", PICK_CATEGORIEEN.slice().sort(function (a, b) {
          return a.naam.localeCompare(b.naam);
        })));
      } else if (modus === "all") {
        /* Alles door elkaar op alfabet: je weet meestal wel hoe iets heet,
           niet in welke categorie de kok het gezet heeft. Of de categorieen
           ertussen staan hangt af van waar de korting vanaf gaat. */
        var bron = soort === "products" ? PICK_PRODUCTEN.slice()
                 : PICK_CATEGORIEEN.concat(PICK_PRODUCTEN);
        bron.sort(function (a, b) { return a.naam.localeCompare(b.naam); });
        pickLijst.appendChild(pickGroep("", bron));
      } else {
        /* Een categorie eruit: de lijst eronder hoeft dan niet nog eens te
           zeggen hoe die heet, dat staat al in de keuze erboven. */
        var kaart = PICK_KAART.filter(function (g) { return g.naam === modus; })[0];
        pickLijst.appendChild(pickGroep("", kaart ? kaart.items : []));
      }
      /* Wat al gekozen is staat alvast aangevinkt: je ziet waar je mee bezig
         was, en een vinkje weghalen haalt het straks ook uit de lijst. */
      var staat = pickNamen(pickActief);
      pickLijst.querySelectorAll(".pickrow").forEach(function (li) {
        if (staat.indexOf(li.dataset.naam) !== -1) li.querySelector("input").checked = true;
      });
      pasPaneelFilter(pickKop);
      zetPickTel();
    }

    function zetPickTel() {
      var aan = pickLijst.querySelectorAll("input:checked").length;
      /* Een product is er een, geen products. */
      pickTel.textContent = aan + " " + pickWoord(aan) + " selected";
      /* Bijschaven mag ook betekenen dat je alles weghaalt. */
      pickAdd.disabled = aan === 0 && !pickBewerkt;
    }

    /* De koppen volgen waar je uit kiest, en of je begint of bijschaaft.
       Staat er al iets in het vak, dan ben je aan het bewerken: dan heet de
       knop Done, want je bent klaar, niet aan het toevoegen. */
    function zetPickKoppen() {
      var soort = pickSoort();
      var cat = soort === "categories";
      var gemengd = soort === "mixed" && pickModus() === "all";
      pickVenster.dataset.pickkind = soort;
      pickTitel.textContent = (pickBewerkt ? "Edit " : "Add ") + pickWoord(2);
      pickZoek.placeholder = "Search " + pickWoord(2);
      /* Staan er categorieen tussen de gerechten, dan heeft de ene een prijs
         en de andere een aantal: daar valt geen kop boven te zetten die
         klopt. Kies je alleen categorieen, dan telt elke regel gerechten. */
      pickKolom.textContent = gemengd ? "Item" : cat ? "Category" : "Product";
      pickKolom2.textContent = gemengd ? "" : cat ? "Products" : "Price";
      pickAdd.textContent = pickBewerkt ? "Done" : "Add";
    }

    function pickOpen(tekst, vak) {
      pickActief = vak || PICKVAKKEN.target;
      pickBewerkt = pickActief.lijst.children.length > 0;
      pickBij.value = "all";
      /* Wat je de vorige keer filterde geldt niet voor deze keer. */
      pickKop.querySelectorAll(".fchip").forEach(function (c) { c.remove(); });
      zetPickKoppen();
      vulFilterMenu(pickZoekblok);
      syncClearAll(pickZoekblok);
      pickZoek.value = tekst || "";
      pickVul();
      pickVenster.hidden = false;
      pickZoek.focus();
      var n = pickZoek.value.length;
      try { pickZoek.setSelectionRange(n, n); } catch (f) {}
    }

    /* De woorden op de pagina zelf volgen de keuze: het zoekveld, de knop op
       een telefoon en het verborgen label erboven. */
    function zetAppliesWoorden() {
      var woord = discApplies.value === "categories" ? "categories" : "products";
      var vak = discView.querySelector("[data-disc-scope]");
      var zoek = vak.querySelector("[data-pick-search]");
      zoek.placeholder = "Search " + woord;
      zoek.setAttribute("aria-label", "Search " + woord);
      var label = vak.querySelector("label");
      if (label) label.textContent = "Search " + woord;
      var knop = vak.querySelector("[data-pick-add-label]");
      if (knop) knop.lastChild.textContent = "Add " + woord;
    }

    /* Van gerechten naar categorieen overstappen laat een lijst staan die
       over iets anders ging -- net als bij de klantsegmenten. */
    discApplies.addEventListener("change", function () {
      wisGekozen(PICKVAKKEN.target);
      zetAppliesWoorden();
    });

    /* Een andere soort betekent een andere lijst, maar wat je al koos blijft
       staan: je zocht het niet voor niets op. */
    pickBij.addEventListener("change", function () {
      pickKop.querySelectorAll(".fchip").forEach(function (c) { c.remove(); });
      zetPickKoppen();
      vulFilterMenu(pickZoekblok);
      syncClearAll(pickZoekblok);
      pickVul();
    });

    function wisGekozen(vak) {
      vak = vak || PICKVAKKEN.target;
      vak.lijst.textContent = "";
      vak.lijst.hidden = true;
    }

    function wisAlleGekozen() {
      Object.keys(PICKVAKKEN).forEach(function (naam) { wisGekozen(PICKVAKKEN[naam]); });
    }

    /* De eerste letter is genoeg: het venster neemt het over. */
    discView.addEventListener("input", function (e) {
      if (!e.target.matches("[data-pick-search]") || !e.target.value) return;
      pickOpen(e.target.value, pickVanuit(e.target));
    });

    discView.addEventListener("click", function (e) {
      var bladeren = e.target.closest("[data-pick-browse]");
      if (bladeren) {
        var vak = pickVanuit(bladeren);
        pickOpen(vak.zoek.value, vak);
        return;
      }
      var weg = e.target.closest(".picked__del");
      if (!weg) return;
      var lijst = weg.closest("[data-pick-picked]");
      weg.closest(".picked__row").remove();
      lijst.hidden = !lijst.children.length;
    });

    pickLijst.addEventListener("change", zetPickTel);

    /* Een gekozen product of categorie onder het zoekveld zetten. Ook gebruikt
       als je een bestaande korting opent. */
    function voegGekozen(naam, meta, vak) {
      vak = vak || PICKVAKKEN.target;
      if (vak.lijst.querySelector('[data-naam="' + naam.replace(/"/g, "") + '"]')) return;
      var rij = pickRegel({ naam: naam, meta: meta || "" }, "picked__row");
      /* Een product staat er met alleen zijn naam; een categorie met het
         aantal producten eronder, zodat je ziet hoeveel de korting raakt. */
      var tekst = document.createElement("span");
      tekst.className = "picked__text";
      var titel = document.createElement("span");
      titel.className = "pickrow__name";
      titel.textContent = naam;
      tekst.appendChild(titel);
      if (pickSoortVan(naam) === "category" && meta) {
        var metaVak = document.createElement("span");
        metaVak.className = "picked__meta";
        metaVak.textContent = meta;
        tekst.appendChild(metaVak);
      }
      var weg = document.createElement("button");
      weg.className = "icon-btn picked__del";
      weg.type = "button";
      weg.setAttribute("aria-label", "Remove " + naam);
      weg.appendChild(pickTeken("i-close"));
      rij.appendChild(pickDuim("pickrow__thumb"));
      rij.appendChild(tekst);
      rij.appendChild(weg);
      vak.lijst.appendChild(rij);
      vak.lijst.hidden = false;
    }

    pickAdd.addEventListener("click", function () {
      var vak = pickActief;
      /* Bij bewerken staat in het venster wat het moet worden, vinkjes weg
         en al: dan is de lijst wat er staat, niet wat erbij komt. Een vinkje
         in een andere soort blijft staan, want die lijst zie je nu niet. */
      if (pickBewerkt) {
        var zichtbaar = [].map.call(pickLijst.querySelectorAll(".pickrow"), function (li) { return li.dataset.naam; });
        [].forEach.call(vak.lijst.querySelectorAll(".picked__row"), function (r) {
          if (zichtbaar.indexOf(r.dataset.naam) !== -1) r.remove();
        });
      }
      [].forEach.call(pickLijst.querySelectorAll(".pickrow"), function (li) {
        if (li.querySelector("input").checked) voegGekozen(li.dataset.naam, li.dataset.meta, vak);
      });
      vak.lijst.hidden = !vak.lijst.children.length;
      vak.zoek.value = "";
      pickVenster.hidden = true;
    });

    /* ---- Klantsegmenten ------------------------------------------------
       Kies je Customer segments bij Eligibility, dan komt er een zoekveld
       met Browse. Typen of Browse opent het venster met de segmenten; wat
       je aanvinkt en toevoegt staat eronder, met een kruisje om het weg te
       halen. Al toegevoegde segmenten staan in het venster al aangevinkt. */
    var SEGMENTEN = [
      { naam: "Customers who haven’t ordered", meta: "12 customers" },
      { naam: "Customers who ordered more than once", meta: "118 customers" },
      { naam: "Abandoned checkouts in the last 30 days", meta: "37 customers" },
      { naam: "Email subscribers", meta: "203 customers" },
      { naam: "Customers who ordered at least once", meta: "187 customers" }
    ];
    var KLANTEN = [
      { naam: "Thomas Jefferson", meta: "4 orders" },
      { naam: "Sanne de Vries", meta: "9 orders" },
      { naam: "Mo El Amrani", meta: "2 orders" },
      { naam: "Lisa Bakker", meta: "14 orders" },
      { naam: "Kevin Groot", meta: "1 order" },
      { naam: "Fatima Yilmaz", meta: "7 orders" },
      { naam: "Daan Visser", meta: "3 orders" },
      { naam: "Iris Smit", meta: "21 orders" },
      { naam: "Bram Hendriks", meta: "5 orders" },
      { naam: "Noor Willemse", meta: "11 orders" }
    ];

    /* Twee keuzes uit Eligibility werken hetzelfde: een zoekveld met Browse,
       een venster met aanvinkbare regels, en wat je toevoegt eronder. Alleen
       de lijst, de woorden en het teken verschillen, dus die staan hier en
       de rest van de code leest ze op. */
    var KIEZERS = {
      "Customer segments": {
        bron: SEGMENTEN, teken: "i-segment",
        titel: "Add customer segments", zoek: "Search customer segments",
        een: "customer segment", meer: "customer segments"
      },
      "Specific customers": {
        bron: KLANTEN, teken: "i-customers",
        titel: "Add customers", zoek: "Search customers",
        een: "customer", meer: "customers"
      }
    };

    var segWie     = document.getElementById("disc-who");
    var segVeld    = discView.querySelector("[data-seg-field]");
    var segZoekPag = document.getElementById("seg-search");
    var segGekozen = document.getElementById("seg-picked");
    var segVenster = document.getElementById("seg-dialog");
    var segZoek    = document.getElementById("seg-zoek");
    var segLijst   = document.getElementById("seg-list");
    var segLeeg    = document.getElementById("seg-empty");
    var segTel     = document.getElementById("seg-count");
    var segAdd     = document.getElementById("seg-add");

    function segAl() {
      return [].map.call(segGekozen.querySelectorAll(".picked__row"), function (r) { return r.dataset.naam; });
    }

    /* Welke van de twee je aan het kiezen bent, of niets bij All: dan valt
       er niemand aan te wijzen. */
    function segSoort() { return KIEZERS[segWie.value] || null; }

    function segVul() {
      var soort = segSoort();
      if (!soort) return;
      var tekst = segZoek.value.trim().toLowerCase();
      var al = segAl();
      segLijst.textContent = "";
      var aantal = 0;
      soort.bron.forEach(function (s) {
        if (tekst && s.naam.toLowerCase().indexOf(tekst) < 0) return;
        aantal++;
        var li = document.createElement("li");
        var regel = document.createElement("label");
        regel.className = "pickrow";
        var vak = document.createElement("input");
        vak.type = "checkbox";
        vak.value = s.naam;
        vak.checked = al.indexOf(s.naam) !== -1;
        var naam = document.createElement("span");
        naam.className = "pickrow__name";
        naam.textContent = s.naam;
        var meta = document.createElement("span");
        meta.className = "pickrow__meta";
        meta.textContent = s.meta;
        regel.appendChild(vak);
        regel.appendChild(naam);
        regel.appendChild(meta);
        li.appendChild(regel);
        segLijst.appendChild(li);
      });
      segLeeg.hidden = aantal > 0;
      zetSegTel();
    }

    function zetSegTel() {
      var soort = segSoort();
      var aan = segLijst.querySelectorAll("input:checked").length;
      segTel.textContent = aan + " " + (aan === 1 ? soort.een : soort.meer) + " selected";
      segAdd.disabled = aan === 0;
    }

    function segOpen(tekst) {
      var soort = segSoort();
      if (!soort) return;
      document.getElementById("seg-title").textContent = soort.titel;
      segZoek.placeholder = soort.zoek;
      segZoek.setAttribute("aria-label", soort.zoek);
      segZoek.value = tekst || "";
      segVul();
      segVenster.hidden = false;
      segZoek.focus();
    }

    segWie.addEventListener("change", function () {
      var soort = segSoort();
      segVeld.hidden = !soort;
      /* Van segmenten naar losse klanten overstappen laat een lijst staan
         die over iets anders ging. */
      segGekozen.textContent = "";
      segGekozen.hidden = true;
      segZoekPag.value = "";
      if (!soort) return;
      segZoekPag.placeholder = soort.zoek;
      segZoekPag.setAttribute("aria-label", soort.zoek);
      segOpen("");
    });
    segZoekPag.addEventListener("input", function () {
      if (segZoekPag.value) segOpen(segZoekPag.value);
    });
    document.getElementById("seg-browse").addEventListener("click", function () { segOpen(segZoekPag.value); });
    segZoek.addEventListener("input", segVul);
    segLijst.addEventListener("change", zetSegTel);

    /* Toevoegen zet de lijst onder het veld gelijk aan wat aangevinkt is:
       wat je uitvinkt gaat er dus ook weer af. */
    segAdd.addEventListener("click", function () {
      var aan = [].map.call(segLijst.querySelectorAll("input:checked"), function (v) { return v.value; });
      var uit = [].map.call(segLijst.querySelectorAll("input:not(:checked)"), function (v) { return v.value; });
      segGekozen.querySelectorAll(".picked__row").forEach(function (r) {
        if (uit.indexOf(r.dataset.naam) !== -1) r.remove();
      });
      var soort = segSoort();
      var al = segAl();
      aan.forEach(function (naam) {
        if (al.indexOf(naam) !== -1) return;
        var s = soort.bron.filter(function (x) { return x.naam === naam; })[0];
        var rij = pickRegel(s, "picked__row");
        rij.appendChild(pickTeken(soort.teken));
        var titel = document.createElement("span");
        titel.className = "pickrow__name";
        titel.textContent = s.naam;
        var weg = document.createElement("button");
        weg.className = "icon-btn picked__del";
        weg.type = "button";
        weg.setAttribute("aria-label", "Remove " + s.naam);
        weg.appendChild(pickTeken("i-close"));
        rij.appendChild(titel);
        rij.appendChild(weg);
        segGekozen.appendChild(rij);
      });
      segGekozen.hidden = !segGekozen.children.length;
      segZoekPag.value = "";
      segVenster.hidden = true;
    });

    segGekozen.addEventListener("click", function (e) {
      var weg = e.target.closest(".picked__del");
      if (!weg) return;
      weg.closest(".picked__row").remove();
      segGekozen.hidden = !segGekozen.children.length;
    });

    /* ---- Een bestaande korting openen ----------------------------------
       Hetzelfde scherm als bij aanmaken, maar gevuld met wat er al staat.
       De soort en de methode leest hij uit de rij; de titel staat in het
       kruimelpad en de knop onderaan bewaart in plaats van aan te maken. */
    var discBewaar = discView.querySelector("[data-created]");
    var discTitel = document.getElementById("disc-title");
    var discCode = document.getElementById("disc-code");
    /* De rij die openstaat, of niets als je er een aanmaakt. */
    var discRij = null;

    /* Waar een korting aan te herkennen is: zijn code, of zijn naam als hij
       vanzelf geldt. Dat is ook wat er in de eerste kolom van de lijst
       staat, dus bewaren schrijft het daarheen terug. */
    function discNaam() {
      var veld = discView.dataset.discMethod === "code" ? discCode : discTitel;
      return veld.value.trim();
    }

    /* Een plek om de soort te zetten, zodat het teken achter het veld en de
       tekst in de lijst er meteen bij kloppen. */
    function zetWaardeSoort(welke) {
      var soort = document.getElementById("disc-kind");
      if (soort.value === welke) return;
      soort.value = welke;
      soort.dispatchEvent(new Event("change", { bubbles: true }));
    }

    function gratis() {
      return document.getElementById("disc-kind").value === "free";
    }

    function halve() {
      return document.getElementById("disc-kind").value === "half";
    }

    /* Gratis en half staan allebei al in het woord: er valt niets in te
       vullen en dus ook niets na te kijken. */
    function zonderGetal() {
      return gratis() || halve();
    }

    /* Gratis is geen getal. Het veld eronder weghalen scheelt niet alleen een
       leeg vak: zolang het er staat vraagt het om een percentage, en 100%
       intypen is dezelfde afspraak twee keer opschrijven. */
    function zetGratis() {
      /* Ook de regel eronder leest hier mee: gratis of een percentage zegt
         iets anders over het goedkoopste gerecht. */
      discView.dataset.discVal = document.getElementById("disc-kind").value;
      discView.querySelector("[data-disc-valfield]").hidden = zonderGetal();
    }

    /* ---- Het getal met een tikje bijstellen ---------------------------- */
    var discWaardeVeld = document.getElementById("disc-value");

    function zetStapKnoppen() {
      var min = discWaardeVeld.min === "" ? null : Number(discWaardeVeld.min);
      var nu = discWaardeVeld.value === "" ? null : Number(discWaardeVeld.value);
      var omlaag = discView.querySelector('[data-step="-1"]');
      if (omlaag) omlaag.disabled = nu === null || (min !== null && nu <= min);
    }

    discView.addEventListener("click", function (e) {
      var stap = e.target.closest("[data-step]");
      if (!stap) return;
      var min = discWaardeVeld.min === "" ? null : Number(discWaardeVeld.min);
      var nu = discWaardeVeld.value === "" ? null : Number(discWaardeVeld.value);
      /* Uit het niets omhoog begint bij het laagste dat mag. */
      var nieuw = nu === null ? (min === null ? 1 : min) : nu + Number(stap.dataset.step);
      if (min !== null && nieuw < min) nieuw = min;
      discWaardeVeld.value = String(nieuw);
      /* Alsof je het zelf had getypt: de balk in de kop hoort het zo ook. */
      discWaardeVeld.dispatchEvent(new Event("input", { bubbles: true }));
    });

    discWaardeVeld.addEventListener("input", zetStapKnoppen);

    /* ---- Alleen op bepaalde dagen -------------------------------------
       Een korting die alleen op dinsdag geldt is geen andere soort korting;
       het is dezelfde korting op minder dagen. Daarom een eigen kaart, en
       elke soort kan hem gebruiken.

       Toevoegen gaat door hetzelfde venster als de klanten hieronder: een
       knop, een lijst om aan te vinken, en wat je koos staat eronder. Het
       potlood brengt je terug naar diezelfde lijst, want weghalen is daar
       ook gewoon een vinkje uitzetten -- een kruisje per dag zou een tweede
       manier zijn om hetzelfde te doen.

       Alles hier heet kortDag...: de openingstijden verderop hebben hun
       eigen dagVenster en dagOpen in dezelfde scope, en die won. */
    var DAGNAMEN = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday",
                     fri: "Friday", sat: "Saturday", sun: "Sunday" };
    var DAGVOLGORDE = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

    var discWeekdays  = document.getElementById("disc-weekdays");
    var discDagenVak  = discView.querySelector("[data-weekdays]");
    var discDagenRij  = discView.querySelector("[data-dagen-rij]");
    var discDagenPil  = discView.querySelector("[data-dagen-pillen]");
    var discDagenKnop = discView.querySelector(".dagen__add");
    var kortDagVenster    = document.getElementById("dagen-dialog");
    var kortDagLijst      = document.getElementById("dagen-list");
    var kortDagTel        = document.getElementById("dagen-count");
    var kortDagAdd        = document.getElementById("dagen-add");

    /* De gekozen dagen, altijd in de volgorde van de week: wie maandag na
       vrijdag aanklikt bedoelt niet dat de week anders loopt. */
    var discDagen = [];

    function kortDagSorteer(lijst) {
      return DAGVOLGORDE.filter(function (d) { return lijst.indexOf(d) !== -1; });
    }

    function toonDagen() {
      discDagenPil.textContent = "";
      discDagen.forEach(function (d) {
        var pil = document.createElement("span");
        pil.className = "dagpil";
        pil.dataset.dag = d;
        pil.textContent = DAGNAMEN[d];
        discDagenPil.appendChild(pil);
      });
      /* Of de knop, of de dagen met het potlood -- nooit allebei. */
      var iets = discDagen.length > 0;
      discDagenRij.hidden = !iets;
      discDagenKnop.hidden = iets;
    }

    function eigenDagen() { return discWeekdays.value === "some"; }

    function zetWeekdagen(eigen) {
      discWeekdays.value = eigen ? "some" : "all";
      discDagenVak.hidden = !eigen;
    }

    discWeekdays.addEventListener("change", function () {
      discDagenVak.hidden = !eigenDagen();
    });

    /* ---- Het venster --------------------------------------------------- */
    function kortDagVakjes() {
      return [].slice.call(kortDagLijst.querySelectorAll("input"));
    }

    function zetKortDagTel() {
      var aan = kortDagVakjes().filter(function (v) { return v.checked; }).length;
      kortDagTel.textContent = aan + " " + (aan === 1 ? "day" : "days") + " selected";
      /* Niets gekozen is geen korting op minder dagen maar geen korting. */
      kortDagAdd.disabled = aan === 0;
    }

    function kortDagOpen() {
      kortDagVakjes().forEach(function (v) { v.checked = discDagen.indexOf(v.value) !== -1; });
      /* De eerste keer heet het toevoegen, daarna wijzigen: anders zegt het
       venster dat je iets toevoegt terwijl je ook dingen weghaalt. Dat geldt
       voor de knop net zo goed als voor de kop. */
      var erStaatAl = discDagen.length > 0;
      document.getElementById("dagen-title").textContent = erStaatAl ? "Change days" : "Add days";
      kortDagAdd.textContent = erStaatAl ? "Save" : "Add";
      zetKortDagTel();
      kortDagVenster.hidden = false;
    }

    kortDagLijst.addEventListener("change", zetKortDagTel);

    discView.addEventListener("click", function (e) {
      if (e.target.closest("[data-dagen-open]")) kortDagOpen();
    });

    kortDagAdd.addEventListener("click", function () {
      discDagen = kortDagSorteer(kortDagVakjes().filter(function (v) { return v.checked; })
                                        .map(function (v) { return v.value; }));
      toonDagen();
      kortDagVenster.hidden = true;
      /* Alsof je in een veld had getypt: de balk in de kop hoort het zo ook. */
      discWeekdays.dispatchEvent(new Event("input", { bubbles: true }));
    });

    function discDagenLeeg() {
      zetWeekdagen(false);
      discDagen = [];
      toonDagen();
    }

    /* Op de lijst een merkje in de Type-kolom, naast het teken van de soort.
       Daar staat al zo een merkje voor een korting die maar voor een groep
       klanten geldt, dus is dit dezelfde plek en niet een nieuwe.

       De kringloop en niet de kalender: een kalender zegt op deze regel al
       dat er een begin- of einddatum is, en wat deze korting onderscheidt is
       dat hij terugkomt. Welke dagen staat in de titel, want een pictogram
       van zeven dagen bestaat niet. */
    function dagenZin(dagen, achtervoegsel) {
      var namen = dagen.map(function (d) { return DAGNAMEN[d] + achtervoegsel; });
      return namen.length === 1 ? namen[0]
           : namen.slice(0, -1).join(", ") + " and " + namen[namen.length - 1];
    }

    function zetDagMerk(rij) {
      var vak = rij.querySelector(".dtype");
      if (!vak) return;
      var oud = vak.querySelector("[data-dagmerk]");
      if (oud) oud.parentNode.removeChild(oud);
      if (rij.dataset.weekly !== "1") return;
      var tekst = dagenZin(kortDagSorteer((rij.dataset.dagen || "").split(",")), "s") + " only";
      var merk = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      merk.setAttribute("class", "icon");
      merk.setAttribute("role", "img");
      merk.setAttribute("aria-label", tekst);
      merk.setAttribute("data-dagmerk", "");
      var titel = document.createElementNS("http://www.w3.org/2000/svg", "title");
      titel.textContent = tekst;
      var gebruik = document.createElementNS("http://www.w3.org/2000/svg", "use");
      gebruik.setAttribute("href", "#i-refresh");
      merk.appendChild(titel);
      merk.appendChild(gebruik);
      vak.appendChild(merk);
    }

    function bewaarDagen(rij) {
      if (!eigenDagen() || !discDagen.length) {
        delete rij.dataset.weekly;
        delete rij.dataset.dagen;
        zetDagMerk(rij);
        return;
      }
      rij.dataset.weekly = "1";
      rij.dataset.dagen = discDagen.join(",");
      zetDagMerk(rij);
    }

    /* ---- Wanneer hij begon blijft staan --------------------------------
       De velden hoorden bij het scherm en niet bij de korting: wie een
       bestaande korting opende kreeg vandaag te zien, of de datum van de
       korting die hij daarvoor had bekeken. Een korting van maart zegt nu
       maart, en je kunt hem nog steeds veranderen.

       De tijd hoort erbij: zonder tijd verspringt een korting die om 18:06
       begon naar middernacht zodra je hem opent. */
    function schedVeld(id) { return document.getElementById(id); }

    function bewaarPlanning(rij) {
      rij.dataset.start = schedVeld("disc-start").value;
      rij.dataset.starttime = schedVeld("disc-starttime").value;
      if (discView.dataset.discEnd === "on" && schedVeld("disc-end").value) {
        rij.dataset.end = schedVeld("disc-end").value;
        rij.dataset.endtime = schedVeld("disc-endtime").value;
      } else {
        delete rij.dataset.end;
        delete rij.dataset.endtime;
      }
    }

    function herstelPlanning(rij) {
      /* Leeg laten als de rij niets weet: schedAlle() zet er dan nu neer,
         net als bij een nieuwe korting. */
      schedVeld("disc-start").value = rij.dataset.start || "";
      schedVeld("disc-starttime").value = rij.dataset.starttime || "";
      schedVeld("disc-end").value = rij.dataset.end || "";
      schedVeld("disc-endtime").value = rij.dataset.endtime || "23:59";
      discView.dataset.discEnd = rij.dataset.end ? "on" : "off";
    }

    function herstelDagen(rij) {
      var eigen = rij.dataset.weekly === "1";
      discDagen = eigen ? kortDagSorteer((rij.dataset.dagen || "").split(",")) : [];
      zetWeekdagen(eigen);
      toonDagen();
    }

    function bewaarWaarde(rij) {
      rij.dataset.val = document.getElementById("disc-value").value;
      rij.dataset.valkind = document.getElementById("disc-kind").value;
    }

    function herstelWaarde(rij) {
      /* Eerst dit, want gratis en half bewaren geen getal: op een leeg getal
         afgaan zou de keuze laten vallen. Een oude ruil die nog een
         percentage draagt wordt half -- meer valt er daar niet te kiezen, en
         anders opent de lijst leeg. */
      if (rij.dataset.valkind === "free") { zetWaardeSoort("free"); return; }
      if (rij.dataset.valkind === "half" || discView.dataset.discType === "bxgy") {
        zetWaardeSoort("half"); return;
      }
      if (!rij.dataset.val) return;
      document.getElementById("disc-value").value = rij.dataset.val;
      /* Een oude regel kan nog euros dragen. Bij gerechten kan dat niet meer,
         en bij een weggevertje ook niet; dan wordt het een percentage. */
      var bewaard = rij.dataset.valkind || "pct";
      var soortNu = discView.dataset.discType;
      if (bewaard === "fix" && (soortNu === "products" || soortNu === "bxgy")) bewaard = "pct";
      zetWaardeSoort(bewaard);
      zetStapKnoppen();
    }

    /* Hoeveel er af gaat, in woorden. Dat is wat er in de lijst staat. */
    function discWaarde(achtervoegsel) {
      var getal = Number(document.getElementById("disc-value").value) || 0;
      var pct = document.getElementById("disc-kind").value === "pct";
      var bedrag = pct ? getal + "%" : "\u20AC " + getal.toFixed(2).replace(".", ",");
      return bedrag + " " + achtervoegsel;
    }

    /* De afspraak bij Buy X get Y, uitgeschreven: hoeveel je koopt, hoeveel
       je krijgt en hoeveel daar vanaf gaat. Honderd procent is geen korting
       meer maar weggeven, dus dan staat er gewoon free. */
    function discStuks(veld) {
      var n = Math.max(1, Number(document.getElementById(veld).value) || 1);
      return n + (n === 1 ? " item" : " items");
    }

    function discRuil() {
      var stuks = discStuks;
      var getal = Number(document.getElementById("disc-value").value) || 0;
      var pct = document.getElementById("disc-kind").value === "pct";
      var eraf = gratis() || (pct && getal >= 100) ? "free"
               : halve() ? "at half price"
               : "at " + (pct ? getal + "%" : "\u20AC " + getal.toFixed(2).replace(".", ",")) + " off";
      var voorwaarde = discView.dataset.discBuys === "amount"
        ? "Spend \u20AC " + (koopBedrag() || 0).toFixed(2).replace(".", ",")
        : "Buy " + stuks("disc-buyqty");
      return voorwaarde + ", get 1 item " + eraf;
    }

    /* De afspraak bij een cadeau. Is er maar een gerecht weg te geven en
       maar een stuks, dan noemt de regel het bij naam: "a free Cold Brew"
       zegt in de lijst meer dan "1 item free", en bij meer gerechten kan
       het juist niet, want dan kiest de klant. */
    function discGift() {
      var namen = pickNamen(PICKVAKKEN.gift);
      var hoeveel = Math.max(1, Number(document.getElementById("disc-giftqty").value) || 1);
      var beloning = hoeveel === 1 && namen.length === 1
        ? "a free " + namen[0]
        : discStuks("disc-giftqty") + " free";
      return "Buy " + discStuks("disc-buyqty") + ", get " + beloning;
    }

    /* Waar een korting vanaf gaat, in een paar woorden: de naam zelf als het
       er een is, anders hoeveel het er zijn. Je kunt gerechten en hele
       categorieen door elkaar kiezen; dan is het geen van beide woorden. */
    function discBereik(namen) {
      if (!namen || !namen.length) return "subtotal";
      if (namen.length === 1) return namen[0];
      var soorten = namen.map(pickSoortVan);
      var woord = soorten.every(function (x) { return x === "category"; }) ? "categories"
                : soorten.every(function (x) { return x === "product"; }) ? "products"
                : "items";
      return namen.length + " " + woord;
    }

    /* Alleen categorieen krijgen het categorieteken; zodra er een gerecht
       tussen staat gaat het over gerechten. */
    function discAlleenCat(namen) {
      return namen.length > 0 && namen.every(function (n) { return pickSoortVan(n) === "category"; });
    }

    /* De cel is een regel: hoeveel eraf gaat en waar vanaf. De namen blijven
       als kenmerk op de rij staan, want ze staan niet meer allemaal in beeld
       en het scherm erachter moet ze toch terug kunnen vinden. */
    function zetDiscCel(rij, titel, namen) {
      if (namen) rij.dataset.items = namen.join(";");
      var omhulsel = document.createElement("span");
      omhulsel.className = "cell";
      var kop = document.createElement("span");
      kop.className = "cell__title";
      kop.textContent = titel;
      omhulsel.appendChild(kop);
      rij.cells[0].textContent = "";
      rij.cells[0].appendChild(omhulsel);
    }

    /* Waar elke soort aan te herkennen is: het teken in de kolom Type en het
       woord waarop je erop kunt filteren. */
    var DISC_SOORTEN = {
      products: { teken: "i-menu-item", naam: "Products",     filter: "Products" },
      /* Drie soorten geven iets weg, dus drie tekens: twee van hetzelfde
         voor 1+1, het pakje voor een echt cadeau, en munten als het aan
         een bedrag hangt. Dat laatste deelt data-kind met 1+1, dus zet de
         bewaartak dat teken er zelf overheen. */
      bxgy:     { teken: "i-copy",      naam: "Buy 1, get 1 free", filter: "Free gifts" },
      gift:     { teken: "i-gift",      naam: "Free gift",    filter: "Free gifts" },
      cart:     { teken: "i-orders",    naam: "Order total",  filter: "Order totals" },
      order:    { teken: "i-ticket",    naam: "Voucher code", filter: "Vouchers" }
    };

    /* Twee tekens vullen hun vak minder ver dan de rest; in de kolom
       staan ze naast de andere, dus krijgen ze hetzelfde tikje mee als
       in het keuzevenster. */
    var ICOON_OP = { "i-copy": " icon--up", "i-coins": " icon--up icon--up--coins" };

    function discTeken(vorm, naam) {
      return '<span class="dtype"><svg class="icon' + (ICOON_OP[vorm] || "") + '" role="img" aria-label="' + naam +
        '"><title>' + naam + '</title><use href="#' + vorm + '"/></svg></span>';
    }

    /* De tabs tellen wat eronder hangt; maak je er een bij, dan klopt het
       oude getal niet meer. */
    function telDiscTabs() {
      var rijen = [].slice.call(document.querySelectorAll('[data-view="discounts"] .table--disc tbody tr'));
      document.querySelectorAll('[data-view="discounts"] .panel__head .tab').forEach(function (tab) {
        var teller = tab.querySelector(".tab__count");
        if (!teller) return;
        var code = /code/i.test(tab.textContent);
        teller.textContent = rijen.filter(function (r) {
          return (r.dataset.method === "code") === code;
        }).length;
      });
    }

    /* Een nieuwe korting hoort in de lijst te komen staan, niet alleen in
       een melding. Hij begint leeg: de takken hieronder vullen hem met wat
       je net hebt ingevuld, dezelfde weg als bij bewerken. */
    function discDoelRij(soort) {
      if (discRij) return discRij;
      var kaart = DISC_SOORTEN[soort];
      var lijf = document.querySelector('[data-view="discounts"] .table--disc tbody');
      var rij = document.createElement("tr");
      rij.dataset.kind = soort;
      rij.dataset.method = soort === "order" ? "code" : "auto";
      rij.dataset.filter = kaart.filter;
      rij.innerHTML = '<td><span class="cell"><span class="cell__title"></span></span></td>' +
        '<td><span class="badge badge--active">Active</span></td>' +
        "<td>" + discTeken(kaart.teken, kaart.naam) + "</td>" +
        '<td class="num">0</td>';
      lijf.appendChild(rij);
      discRij = rij;
      return rij;
    }

    /* Na het bewaren staat de lijst anders: tellers bijwerken en het filter
       opnieuw toepassen, anders staat een nieuwe rij onder de verkeerde tab. */
    function naDiscBewaren() {
      telDiscTabs();
      pasPaneelFilter(document.querySelector('[data-view="discounts"] .panel__head'));
    }

    /* ---- Nazien voor het bewaren ---------------------------------------
       Eerst gaf Save niets terug als er iets ontbrak: de knop deed het,
       er gebeurde alleen niets. Nu staat er wat er mis is, op twee plekken.

       Bij het veld zelf, want daar moet je zijn. En bovenaan een lijst,
       want de kaarten passen niet samen op een scherm en anders zoek je
       naar de rode rand. Elke regel in die lijst brengt je naar het veld.

       Pas nakijken als je op Save hebt gedrukt, en daarna bij elke wijziging
       opnieuw: een leeg veld rood maken voordat iemand iets heeft kunnen
       invullen is een verwijt voor iets wat nog niet gebeurd is. */
    var discFoutVak   = discView.querySelector("[data-disc-errors]");
    var discFoutKop   = discView.querySelector("[data-disc-errors-head]");
    var discFoutLijst = discView.querySelector("[data-disc-errors-list]");
    var discNagekeken = false;

    /* Per fout: de regel onder het veld, en het veld dat de rode rand
       krijgt. De dagen hebben geen veld -- daar staat een knop -- dus
       blijft het bij de regel eronder. */
    /* Genoeg stuks of genoeg geld: dezelfde korting, een andere voorwaarde.
       Welke het is kiest de winkelier in het keuzevenster -- 1+1 gratis of
       Spend X get Y -- en daarna ligt het vast voor dit scherm. Het staat
       als data-disc-buys op de view; de kop, de uitleg en de velden lezen
       het uit de stylesheet. */
    function zetKoopSoort(soort) {
      discView.dataset.discBuys = soort;
      /* De keuzelijst staat er bij een bedrag niet, dus mag er ook geen
         "half price" in blijven staan van een vorige keer: dan zou het
         scherm gratis beloven en de korting iets anders doen. */
      if (soort === "amount") zetWaardeSoort("free");
      zetKoopBereik();
    }

    /* Waar de klant zijn bedrag of stuks aan moet besteden: alles, losse
       gerechten of hele categorieen. */
    var koopBereikWas = "some";

    /* Bij een bedrag staat de keuzelijst er niet, dus gaat het daar altijd
       over gerechten. */
    function koopWoord() {
      return discView.dataset.discBuys !== "amount" &&
        document.getElementById("disc-buyscope").value === "categories"
        ? "categories" : "products";
    }

    /* De lijst staat er altijd: een campagne zonder gerechten bestaat niet
       meer sinds All products weg is. De woorden erin volgen de keuze --
       zoeken naar een "product" terwijl je categorieen kiest klopt niet met
       wat het venster laat zien. */
    function zetKoopBereik() {
      var bereik = document.getElementById("disc-buyscope").value;
      discView.querySelector("[data-buys-pick]").hidden = false;
      var woord = koopWoord();
      var zoek = document.getElementById("disc-buysearch");
      zoek.placeholder = "Search " + woord;
      zoek.setAttribute("aria-label", "Search " + woord);
      var label = discView.querySelector('label[for="disc-buysearch"]');
      if (label) label.textContent = "Search " + woord;
      var knop = discView.querySelector("[data-buys-pick] [data-pick-add-label]");
      if (knop) knop.lastChild.textContent = "Add " + woord;
      koopBereikWas = bereik;
    }

    function koopBedrag() {
      return parseFloat(document.getElementById("disc-buyamount").value);
    }

    /* Tot tien in woorden, daarboven in cijfers: "choose fourteen of the
       following" leest slechter dan 14, en zo ver komt een gerecht toch niet. */
    var DISC_FOUTEN = {
      value:  { veld: function () { return discWaardeVeld; } },
      target: { veld: function () { return document.getElementById("disc-search"); } },
      buys:   { veld: function () { return document.getElementById("disc-buysearch"); } },
      gift:   { veld: function () { return document.getElementById("disc-giftsearch"); } },
      bedrag: { veld: function () { return document.getElementById("disc-buyamount"); } },
      dagen:  { veld: function () { return null; } }
    };

    function discFoutRegel(sleutel) {
      return discView.querySelector('[data-disc-error="' + sleutel + '"]');
    }

    function discFoutenWis() {
      discNagekeken = false;
      discFoutVak.hidden = true;
      Object.keys(DISC_FOUTEN).forEach(function (sleutel) {
        var regel = discFoutRegel(sleutel);
        if (regel) regel.hidden = true;
        var veld = DISC_FOUTEN[sleutel].veld();
        if (veld) veld.classList.remove("input--error");
      });
    }

    /* Wat de korting afhaalt heet anders per keuze, dus zegt de fout het
       ook anders: "Specific products" tegen iemand die producten koos. */
    function discDoelWoord() {
      return discApplies.value === "categories" ? "Specific categories" : "Specific products";
    }

    function discWatMist() {
      var mist = [];
      var soort = discView.dataset.discType;
      /* Een korting van niets is geen korting. Gratis is de uitzondering:
         daar staat het bedrag al in het woord. */
      var getal = parseFloat(discWaardeVeld.value);
      if (zonderGetal()) {
        /* Niets in te vullen, dus niets na te kijken. */
      } else if (!discWaardeVeld.value.trim()) {
        mist.push({ sleutel: "value", tekst: "Discount value can’t be blank" });
      } else if (!(getal > 0)) {
        mist.push({ sleutel: "value", tekst: "Discount value must be more than 0" });
      }
      if (soort === "products" && !pickNamen(PICKVAKKEN.target).length) {
        mist.push({ sleutel: "target", tekst: discDoelWoord() + " must be added" });
      }
      if (soort === "bxgy") {
        if (discView.dataset.discBuys === "amount" && !(koopBedrag() > 0)) {
          mist.push({ sleutel: "bedrag", tekst: "Minimum purchase amount must be more than 0" });
        }
        /* Een campagne zonder gerechten is geen campagne. */
        if (!pickNamen(PICKVAKKEN.buys).length) {
          mist.push({
            sleutel: "buys",
            tekst: (koopWoord() === "categories" ? "Categories" : "Products") +
                   " in this campaign must be added"
          });
        }
      }
      /* Bij een cadeau twee lijsten, en allebei moeten ze gevuld zijn: een
         voorwaarde zonder gerechten geldt nergens, een cadeau zonder
         gerechten is niets. */
      if (soort === "gift") {
        if (!pickNamen(PICKVAKKEN.buys).length) {
          mist.push({
            sleutel: "buys",
            tekst: (koopWoord() === "categories" ? "Categories" : "Products") +
                   " in this campaign must be added"
          });
        }
        if (!pickNamen(PICKVAKKEN.gift).length) {
          mist.push({ sleutel: "gift", tekst: "Free products must be added" });
        }
      }
      /* Specifieke dagen zonder dagen is hetzelfde als geen korting: hij
       loopt dan nooit. */
      if (eigenDagen() && !discDagen.length) {
        mist.push({ sleutel: "dagen", tekst: "At least one day must be added" });
      }
      return mist;
    }

    function discFoutenToon(mist) {
      discFoutenWis();
      discNagekeken = true;
      if (!mist.length) return;
      mist.forEach(function (fout) {
        var regel = discFoutRegel(fout.sleutel);
        if (regel) {
          regel.hidden = false;
          /* De regel onder het veld zegt hetzelfde als die bovenaan: bij
             Applies to hangt de tekst van je keuze af. */
          var tekstvak = regel.querySelector("[data-disc-error-text]");
          if (tekstvak) tekstvak.textContent = fout.tekst;
        }
        var veld = DISC_FOUTEN[fout.sleutel].veld();
        if (veld) veld.classList.add("input--error");
      });
      discFoutKop.textContent = mist.length === 1
        ? "There is 1 error with this discount:"
        : "There are " + mist.length + " errors with this discount:";
      discFoutLijst.textContent = "";
      mist.forEach(function (fout) {
        var li = document.createElement("li");
        var knop = document.createElement("button");
        knop.type = "button";
        knop.className = "alert__jump";
        knop.textContent = fout.tekst;
        knop.dataset.discJump = fout.sleutel;
        li.appendChild(knop);
        discFoutLijst.appendChild(li);
      });
      discFoutVak.hidden = false;
      discFoutVak.scrollIntoView({ block: "nearest" });
      discFoutVak.focus();
    }

    /* Een regel uit de lijst brengt je naar het veld. Is er geen veld, zoals
       bij de dagen, dan naar de regel onder de knop: dan zie je in elk geval
       waar het over gaat. */
    discView.addEventListener("click", function (e) {
      var knop = e.target.closest("[data-disc-jump]");
      if (!knop) return;
      var sleutel = knop.dataset.discJump;
      var veld = DISC_FOUTEN[sleutel].veld();
      var doel = veld || discFoutRegel(sleutel);
      if (!doel) return;
      doel.scrollIntoView({ block: "center", behavior: "smooth" });
      if (veld) veld.focus({ preventScroll: true });
    });

    /* Na het eerste nakijken loopt het mee met wat je verandert: een fout
       die je oplost hoort weg te gaan zonder dat je opnieuw op Save drukt. */
    function discHerzie() {
      if (!discNagekeken) return;
      var mist = discWatMist();
      if (!mist.length) { discFoutenWis(); return; }
      discFoutKop.textContent = mist.length === 1
        ? "There is 1 error with this discount:"
        : "There are " + mist.length + " errors with this discount:";
      var was = discFoutVak.hidden;
      discFoutenToon(mist);
      /* Niet opnieuw naar boven springen terwijl je aan het typen bent. */
      if (!was) discFoutVak.blur();
    }

    discBewaar.addEventListener("click", function (e) {
      /* Deze knop draagt data-created, en daar hangt een regel aan die het
         scherm sluit en "Discount created" meldt -- ongeacht wat hier
         gebeurt. Alleen teruggeven is dus niet genoeg: zonder deze stop
         zou je bij een fout de melding krijgen dat het gelukt is. */
      var mist = discWatMist();
      if (mist.length) {
        e.stopPropagation();
        discFoutenToon(mist);
        return;
      }
      discFoutenWis();
      /* Bij Buy X get Y staat de afspraak in de lijst, dus valt er geen naam
         te bewaren; wel wat de klant koopt en wat hij krijgt, allebei op de
         rij, zodat je ze bij het openen terugziet. */
      /* Zonder code en zonder eigen naam: hij heet naar wat hij afhaalt. */
      if (discView.dataset.discType === "cart") {
        var afgehaald = discWaarde("off") + " subtotal";
        var nieuw = !discRij;
        var kortingsrij = discDoelRij("cart");
        zetDiscCel(kortingsrij, afgehaald, null);
        bewaarWaarde(kortingsrij);
        bewaarDagen(kortingsrij);
        bewaarPlanning(kortingsrij);
        discBewaar.dataset.created = afgehaald + (nieuw ? " created" : " updated");
        naDiscBewaren();
        return;
      }
      if (discView.dataset.discType === "bxgy") {
        var meedoen = pickNamen(PICKVAKKEN.buys);
        var afspraak = discRuil();
        var nieuwBxgy = !discRij;
        var ruilrij = discDoelRij("bxgy");
        ruilrij.dataset.items = meedoen.join(";");
        /* Een rij van voor de samenvoeging draagt nog twee lijsten. */
        delete ruilrij.dataset.buys;
        delete ruilrij.dataset.getqty;
        ruilrij.dataset.buyqty = document.getElementById("disc-buyqty").value;
        ruilrij.dataset.buysmode = discView.dataset.discBuys;
        ruilrij.dataset.buyamount = document.getElementById("disc-buyamount").value;
        ruilrij.dataset.buyscope = document.getElementById("disc-buyscope").value;
        /* Twee regels in het keuzevenster, een soort in de code: het teken
           in de kolom volgt dus wat je koos en niet alleen data-kind. Dit
           moet voor bewaarDagen, want die hangt het dagmerkje in dezelfde
           cel en deze regel schrijft hem helemaal opnieuw. */
        ruilrij.cells[2].innerHTML = discView.dataset.discBuys === "amount"
          ? discTeken("i-coins", "Spend X get Y")
          : discTeken("i-copy", "Buy 1, get 1 free");
        bewaarWaarde(ruilrij);
        bewaarDagen(ruilrij);
        bewaarPlanning(ruilrij);
        zetDiscCel(ruilrij, afspraak, null);
        discBewaar.dataset.created = afspraak + (nieuwBxgy ? " created" : " updated");
        naDiscBewaren();
        return;
      }
      /* Een cadeau draagt twee lijsten: waar de klant uit koopt en wat hij
         ervoor krijgt. Allebei op de rij, zodat je ze bij het openen weer
         voor je hebt. */
      if (discView.dataset.discType === "gift") {
        var cadeau = discGift();
        var nieuwGift = !discRij;
        var giftrij = discDoelRij("gift");
        giftrij.dataset.items = pickNamen(PICKVAKKEN.buys).join(";");
        giftrij.dataset.gift = pickNamen(PICKVAKKEN.gift).join(";");
        giftrij.dataset.buyqty = document.getElementById("disc-buyqty").value;
        giftrij.dataset.giftqty = document.getElementById("disc-giftqty").value;
        giftrij.dataset.buyscope = document.getElementById("disc-buyscope").value;
        bewaarWaarde(giftrij);
        bewaarDagen(giftrij);
        bewaarPlanning(giftrij);
        zetDiscCel(giftrij, cadeau, null);
        discBewaar.dataset.created = cadeau + (nieuwGift ? " created" : " updated");
        naDiscBewaren();
        return;
      }
      if (discView.dataset.discType === "products") {
        var doelvak = PICKVAKKEN.target;
        var namen = pickNamen(doelvak);
        var nieuwProd = !discRij;
        var prodrij = discDoelRij("products");
        zetDiscCel(prodrij, discWaarde("off") + " " + discBereik(namen), namen);
        bewaarWaarde(prodrij);
        /* Het soortteken volgt Applies to: een bord voor gerechten, het
           categorieteken voor categorieen. */
        var cat = discApplies.value === "categories";
        var woord = cat ? (namen.length > 1 ? "Categories" : "Category")
                        : (namen.length > 1 ? "Products" : "Product");
        prodrij.cells[2].innerHTML = discTeken(cat ? "i-categories" : "i-menu-item", woord);
        /* Na het soortteken: het dagmerkje hangt in diezelfde cel, en die
           regel hierboven schrijft hem helemaal opnieuw. */
        bewaarDagen(prodrij);
        bewaarPlanning(prodrij);
        discBewaar.dataset.created = "Discount " + (nieuwProd ? "created" : "updated");
        naDiscBewaren();
        return;
      }
      var naam = discNaam();
      if (!naam) return;
      /* Een voucher haalt zijn bedrag van de hele bestelling af; de code
         waarmee de gast hem invoert staat in het scherm erachter. */
      var nieuweBon = !discRij;
      var bonrij = discDoelRij(discView.dataset.discType);
      if (bonrij.dataset.method === "code") {
        bonrij.dataset.code = naam;
        zetDiscCel(bonrij, discWaarde("off") + " subtotal", null);
        bewaarWaarde(bonrij);
      } else {
        zetDiscCel(bonrij, naam, null);
      }
      bewaarDagen(bonrij);
      bewaarPlanning(bonrij);
      /* De melding noemt wat er nu staat, niet wat er stond. */
      discBewaar.dataset.created = naam + (nieuweBon ? " created" : " updated");
      naDiscBewaren();
    });

    document.addEventListener("click", function (e) {
      var rij = e.target.closest('[data-view="discounts"] tbody tr');
      if (!rij) return;
      /* De teller opent zijn eigen lijstje, niet de korting. */
      if (e.target.closest(".codes__more")) return;

      discVullen = true;
      discRij = rij;
      /* Wat er in de cel staat is de waarde van de korting; waar hij op
         slaat en hoe hij heet staan als kenmerk op de rij. */
      var titel = rij.dataset.code || rij.querySelector(".cell__title").textContent.trim();
      /* Soort en methode staan op de rij zelf: de lijst toont alleen tekens. */
      var methode = rij.dataset.method === "code" ? "code" : "automatic";
      var soort = rij.dataset.kind || "products";

      zetDiscSoort(soort);
      /* Bij een productkorting zijn de producten of categorieen de naam: die
         komen weer onder het zoekveld te staan. */
      /* Een vak opnieuw vullen uit wat er op de rij staat. */
      function vulVak(vak, namen) {
        wisGekozen(vak);
        if (!namen) return;
        namen.split(";").forEach(function (naam) {
          voegGekozen(naam, pickItemVan(naam).meta, vak);
        });
      }

      wisAlleGekozen();
      if (soort === "products" && rij.dataset.items) {
        var opgeslagen = rij.dataset.items.split(";");
        discApplies.value = discAlleenCat(opgeslagen) ? "categories" : "products";
        zetAppliesWoorden();
        vulVak(PICKVAKKEN.target, rij.dataset.items);
        titel = "Amount off products";
      }
      /* Bij Buy X get Y staat er een lijst op de rij: de gerechten die
         meedoen. De klant koopt eruit en krijgt zijn tweede eruit. */
      if (soort === "bxgy") {
        vulVak(PICKVAKKEN.buys, rij.dataset.items);
        document.getElementById("disc-buyqty").value = rij.dataset.buyqty || 1;
        document.getElementById("disc-buyamount").value = rij.dataset.buyamount || "";
        document.getElementById("disc-buyscope").value =
          rij.dataset.buyscope === "categories" ? "categories" : "some";
        zetKoopSoort(rij.dataset.buysmode || "qty");
        zetKoopBereik();
      }
      /* En bij een cadeau twee lijsten uit elkaar: de ene vult het koopstuk,
         de andere het cadeaustuk. */
      if (soort === "gift") {
        vulVak(PICKVAKKEN.buys, rij.dataset.items);
        vulVak(PICKVAKKEN.gift, rij.dataset.gift);
        document.getElementById("disc-buyqty").value = rij.dataset.buyqty || 1;
        document.getElementById("disc-giftqty").value = rij.dataset.giftqty || 1;
        document.getElementById("disc-buyscope").value =
          rij.dataset.buyscope === "categories" ? "categories" : "some";
        zetKoopSoort("qty");
        zetKoopBereik();
      }
      if (soort === "cart") titel = "Amount off order";
      herstelWaarde(rij);
      herstelDagen(rij);
      herstelPlanning(rij);
      var stand = soort === "order" ? "code" : "auto";
      zetDiscMethode(stand);
      /* De naam staat in de code of in het titelveld, nooit in allebei; het
         andere veld leegmaken, anders blijft de vorige korting erin staan. */
      discCode.value = methode === "code" ? titel : "";
      discTitel.value = methode === "code" ? "" : titel;

      /* Bewerken maakt niets aan, dus de knop zegt wat hij doet. */
      discBewaar.textContent = "Save discount";
      discBewaar.dataset.created = titel + " updated";

      openPageSub("discount-new", titel);
      zetDiscActies(rij);
      schedAlle();
      discKlaarMetVullen();
    });


    /* ---- Bewaren staat in de balk in de kop ---------------------------
       Zoals overal waar je iets wijzigt. Onderin de pagina stonden ze ook,
       maar dan moet je eerst naar beneden om te zien dat er iets te bewaren
       valt. De knop bestaat nog wel: hij weet wat bewaren hier betekent, en
       de balk drukt hem in. */
    var discVullen = false;

    function discWijziging(e) {
      /* Tijdens het vullen van het scherm verandert er van alles, maar niet
         door de gebruiker; dan valt er ook niets te bewaren. */
      if (discVullen) return;
      if (e && zoekGebaar(e)) return;
      if (e && e.target && e.target.matches && e.target.matches("[data-pick-search]")) return;
      markUnsaved("Discount");
      discHerzie();
    }
    discView.addEventListener("input", discWijziging);
    discView.addEventListener("change", discWijziging);

    /* Wat je kiest komt uit een venster en niet uit een veld, dus is er geen
       change om op te wachten. De lijstjes zelf zeggen wanneer er iets bij
       komt of af gaat. */
    var discKijker = new MutationObserver(function () { discWijziging(); });
    discView.querySelectorAll("[data-pick-picked]").forEach(function (lijst) {
      discKijker.observe(lijst, { childList: true });
    });

    /* De waarnemer meldt zich als microtaak, dus na dit blok. Het vlaggetje
       gaat daarom een tik later uit, anders komt de balk alsnog op. */
    function discKlaarMetVullen() {
      discFoutenWis();
      setSavebar(false);
      savebarClaim("discount");
      setTimeout(function () { discVullen = false; }, 0);
    }

    savebar.addEventListener("click", function (e) {
      if (savebarEigenaar !== "discount") return;
      var actie = e.target.closest("[data-save]");
      if (!actie) return;
      /* De knop regelt de regel in de lijst, de terugkeer en de melding. */
      if (actie.dataset.save === "save") discBewaar.click();
      else backToList();
    });

    /* ---- Een korting stilzetten of weggooien --------------------------
       Allebei horen ze bij een korting die er al is, dus staan ze achter
       More actions op zijn eigen scherm en niet in de lijst: daar zou je ze
       per ongeluk raken terwijl je aan het bladeren bent. */
    var discActies = document.querySelector("[data-disc-acties]");
    var discStandWoord = discActies.querySelector("[data-disc-stand-woord]");
    var discStandTeken = discActies.querySelector("[data-disc-stand] use");

    function discLoopt(rij) {
      return !/expired/i.test(rij.cells[1].textContent);
    }

    /* Het menu zegt wat er gaat gebeuren, niet wat er is: bij een korting die
       stilstaat heet dezelfde regel Activate. */
    function zetDiscActies(rij) {
      discActies.hidden = !rij;
      if (!rij) return;
      var loopt = discLoopt(rij);
      discStandWoord.textContent = loopt ? "Deactivate" : "Activate";
      discStandTeken.setAttribute("href", loopt ? "#i-pause" : "#i-play");
    }

    function zetDiscStand(rij, loopt) {
      rij.cells[1].innerHTML = loopt
        ? '<span class="badge badge--active">Active</span>'
        : '<span class="badge badge--muted">Expired</span>';
    }

    /* Uitzetten is hetzelfde als zeggen dat hij nu stopt, dus krijgt hij een
       einde op dit moment -- anders staat er Expired bij een korting die
       volgens zijn eigen planning nog loopt.

       Weer aanzetten haalt dat einde weg. Had hij er zelf al een, dan komt
       die terug: dat is een datum die iemand heeft ingevuld, en die hoort
       niet te verdwijnen omdat de korting een tijdje uit heeft gestaan. */
    function zetDiscEinde(rij, aan) {
      if (aan) {
        if (rij.dataset.endWas) {
          rij.dataset.end = rij.dataset.endWas;
          rij.dataset.endtime = rij.dataset.endtimeWas || "23:59";
        } else {
          delete rij.dataset.end;
          delete rij.dataset.endtime;
        }
        delete rij.dataset.endWas;
        delete rij.dataset.endtimeWas;
        return;
      }
      if (rij.dataset.end) {
        rij.dataset.endWas = rij.dataset.end;
        rij.dataset.endtimeWas = rij.dataset.endtime || "23:59";
      }
      var nu = new Date();
      var twee = function (n) { return ("0" + n).slice(-2); };
      rij.dataset.end = nu.getFullYear() + "-" + twee(nu.getMonth() + 1) + "-" + twee(nu.getDate());
      rij.dataset.endtime = twee(nu.getHours()) + ":" + twee(nu.getMinutes());
    }

    discActies.addEventListener("click", function (e) {
      if (!discRij) return;
      var rij = discRij;
      if (e.target.closest("[data-disc-stand]")) {
        var aan = !discLoopt(rij);
        zetDiscStand(rij, aan);
        zetDiscEinde(rij, aan);
        naDiscBewaren();
        backToList();
        showToast("Discount " + (aan ? "activated" : "deactivated"));
        return;
      }
      if (e.target.closest("[data-disc-del]")) {
        var naam = rij.dataset.code || rij.querySelector(".cell__title").textContent.trim();
        vraag({
          titel: "Delete discount?",
          tekst: naam + " will be removed from your discounts. This can’t be undone.",
          knop: "Delete",
          actie: function () {
            rij.remove();
            discRij = null;
            naDiscBewaren();
            backToList();
            showToast("Discount deleted");
          }
        });
      }
    });

    document.getElementById("disc-generate").addEventListener("click", function () {
      codeTeller++;
      document.getElementById("disc-code").value = codeBlok(8, codeTeller);
    });

    discView.addEventListener("change", function (e) {
      if (e.target.id === "disc-kind") {
        if (!zonderGetal()) discUnit.textContent = e.target.value === "pct" ? "%" : "€";
        zetGratis();
      }
      if (e.target.name === "disc-min") discView.dataset.discMin = e.target.value;
      if (e.target.id === "disc-buyscope") {
        /* Van gerechten naar categorieen laat een lijst staan die over iets
           anders ging -- net als bij Applies to. */
        if (koopBereikWas !== e.target.value) wisGekozen(PICKVAKKEN.buys);
        zetKoopBereik();
      }
      if (e.target.id === "disc-cap") discView.dataset.discCap = e.target.checked ? "on" : "off";

    });
  }

  var campAudience = document.getElementById("camp-audience");
  if (campAudience) {
    /* Het aantal ontvangers staat op twee plekken; die mogen niet uiteenlopen. */
    function syncOntvangers() {
      var n = Number(campAudience.value).toLocaleString("nl-NL");
      document.getElementById("camp-count").textContent = n;
      document.getElementById("camp-count-btn").textContent = n;
    }
    campAudience.addEventListener("change", syncOntvangers);
    syncOntvangers();

    document.querySelectorAll('input[name="camp-when"]').forEach(function (radio, i) {
      radio.addEventListener("change", function () {
        document.getElementById("camp-date").disabled = i === 0;
        document.getElementById("camp-time").disabled = i === 0;
      });
    });
  }

  /* ---- Online Store: sectienavigatie binnen de pagina -------------------- */
  var storeView = document.querySelector('[data-view="online-store"]');
  var storeNav  = storeView && storeView.querySelector(".store__nav");

  if (storeNav) {
    /* Het oog verbergt een sectie op de site zonder hem hier weg te gooien:
       je houdt de tekst en de afbeelding, ze staan alleen even niet op de
       voorpagina. Daarom staat het oog in de regel en niet in de kaart. */
    storeNav.addEventListener("click", function (e) {
      var oog = e.target.closest("[data-store-eye]");
      if (oog) {
        e.preventDefault();
        var regel = oog.closest(".store__row");
        var uit = !regel.classList.contains("is-uit");
        regel.classList.toggle("is-uit", uit);
        oog.setAttribute("aria-pressed", String(uit));
        oog.querySelector("use").setAttribute("href", uit ? "#i-eye-off" : "#i-eye");
        var naam = regel.querySelector(".nav__item span").textContent;
        oog.setAttribute("aria-label", (uit ? "Show " : "Hide ") + naam);
        showToast(naam + (uit ? " hidden on your store" : " shown on your store"));
        return;
      }

      var item = e.target.closest("[data-store]");
      if (!item) return;
      e.preventDefault();
      activate(item, storeNav);
      storeView.querySelectorAll("[data-store-view]").forEach(function (paneel) {
        paneel.hidden = paneel.dataset.storeView !== item.dataset.store;
      });
    });

    /* Het vierkantje voor een kleurveld laat zien wat erin staat, ook bij het
       openen: een veld met een code erin en een vierkantje in een andere
       kleur spreken elkaar tegen. */
    storeView.querySelectorAll("[data-kleur]").forEach(function (veld) {
      var chip = veld.previousElementSibling;
      function toonKleur() {
        var kleur = veld.value.trim();
        if (!/^#[0-9a-f]{3,8}$/i.test(kleur)) return;
        chip.style.background = kleur;
      }
      veld.addEventListener("input", toonKleur);
      toonKleur();
    });

    /* Merkkleur meteen doorvoeren in de voorbeeldknop. */
    var brandInput = document.getElementById("brand-color");
    var brandChip  = document.getElementById("brand-chip");
    var brandBtn   = document.getElementById("brand-preview-btn");
    function toonMerkkleur() {
      var kleur = brandInput.value.trim();
      if (!/^#[0-9a-f]{3,8}$/i.test(kleur)) return;
      brandChip.style.background = kleur;
      brandBtn.style.background = kleur;
    }
    brandInput.addEventListener("input", toonMerkkleur);
    /* Ook bij het openen: anders staat de knop in de voorbeeldkaart in een
       andere kleur dan het veld erboven zegt. */
    toonMerkkleur();

    /* De sliders en hun getalvelden houden elkaar bij. */
    storeView.querySelectorAll(".srow").forEach(function (rij) {
      var range = rij.querySelector('input[type="range"]');
      var getal = rij.querySelector('input[type="number"]');
      if (!range || !getal) return;
      range.addEventListener("input", function () { getal.value = range.value; });
      getal.addEventListener("input", function () { range.value = getal.value; });
    });

    /* ---- Dezelfde sectie, twee talen -------------------------------------
       De knoppen boven de velden wisselen om wat erin staat. De Engelse tekst
       staat in het veld zelf, de Nederlandse in data-nl; vanaf dan houdt elke
       taal bij wat je er zelf van maakt, zolang je op de pagina bent. Zelfde
       aanpak als bij een gerecht. */
    storeView.querySelectorAll(".langtabs").forEach(function (knoppen) {
      var kaart = knoppen.closest("[data-store-view]");
      /* Niet elk veld in zo'n kaart heeft twee talen: een bestemming of een
         kleurcode is in het Nederlands hetzelfde. Die dragen data-zelfde en
         blijven hier buiten. */
      var velden = [].slice.call(kaart.querySelectorAll(".field .input:not([data-zelfde])"));
      if (!velden.length) return;

      var taal = "en";
      var tekst = { en: [], nl: [] };
      velden.forEach(function (veld) {
        tekst.en.push(veld.value);
        tekst.nl.push(veld.dataset.nl || "");
      });

      knoppen.addEventListener("click", function (e) {
        var knop = e.target.closest("[data-lang]");
        if (!knop || knop.dataset.lang === taal) return;
        /* Eerst vastleggen wat er nu staat, anders raak je het kwijt zodra je
           omwisselt. */
        velden.forEach(function (veld, i) { tekst[taal][i] = veld.value; });
        taal = knop.dataset.lang;
        velden.forEach(function (veld, i) { veld.value = tekst[taal][i]; });
        knoppen.querySelectorAll("[data-lang]").forEach(function (b) {
          var aan = b === knop;
          b.classList.toggle("is-active", aan);
          /* De stand staat niet alleen in de kleur: wie laat voorlezen hoort
             welke taal aanstaat. */
          b.setAttribute("aria-pressed", String(aan));
        });
      });
    });

    /* ---- Afzenderadres: een gratis mailbox verstuurt niet op eigen naam ----
     Gmail en de andere grote diensten laten een ander hun adres niet
     gebruiken, dus komt de mail aan vanaf een adres van ons. Dat is niet
     fout, maar de gast herkent het niet, en dat hoort hij te weten voordat
     hij het zo laat staan. Bij een eigen domein speelt het niet, dus dan
     staat de melding er ook niet. */
  var afzender = document.getElementById("sender-email");

  if (afzender) {
    var afzenderNote = document.getElementById("sender-note");
    var afzenderAlias = document.getElementById("sender-alias");
    var GRATIS = ["gmail.com", "googlemail.com", "outlook.com", "hotmail.com",
                  "live.com", "msn.com", "yahoo.com", "icloud.com", "me.com",
                  "aol.com", "ziggo.nl", "kpnmail.nl", "telfort.nl", "home.nl"];

    function toonAfzenderNote() {
      var adres = afzender.value.trim().toLowerCase();
      var apenstaart = adres.lastIndexOf("@");
      var domein = apenstaart < 0 ? "" : adres.slice(apenstaart + 1);
      var gratis = GRATIS.indexOf(domein) !== -1;
      afzenderNote.hidden = !gratis;
      if (!gratis) return;
      /* Het adres dat de gast ziet is afgeleid van het zijne, zodat je
         herkent dat het om jouw mailbox gaat. */
      var naam = adres.slice(0, apenstaart).replace(/[^a-z0-9]+/g, "");
      afzenderAlias.textContent = "store+" + (naam.slice(0, 12) || "store") + "@opiningmail.com";
    }

    afzender.addEventListener("input", toonAfzenderNote);
    toonAfzenderNote();
  }

  /* ---- Een afbeelding kiezen -------------------------------------------
       Kiezen of erin slepen; het beeld blijft in de browser, want een
       prototype heeft geen plek om het heen te sturen. Daarom leest hij het
       bestand uit en zet hij het beeld er zelf in: zo zie je meteen wat je
       gekozen hebt. */
    var BEELD_MAX = 5 * 1048576;

    function toonBeeld(vak, bestand) {
      if (!bestand) return;
      if (!/^image\//.test(bestand.type)) { showToast("Choose an image file"); return; }
      if (bestand.size > BEELD_MAX) { showToast("This image is larger than 5 MB"); return; }

      var lezer = new FileReader();
      lezer.onload = function () {
        var beeld = vak.querySelector(".drop__beeld");
        beeld.querySelector("img").src = lezer.result;
        beeld.querySelector(".drop__name").textContent = bestand.name;
        beeld.hidden = false;
        vak.querySelector(".drop__empty").hidden = true;
        vak.classList.add("drop--filled");
        beeldGewijzigd(vak);
      };
      lezer.readAsDataURL(bestand);
    }

    /* Het logo van de winkel en de foto van een gerecht gaan door hetzelfde
       vak. Alleen de winkel heeft een savebar; een gerecht bewaar je onderin. */
    function beeldGewijzigd(vak) {
      if (storeView.contains(vak)) markUnsaved("Online store");
    }

    document.querySelectorAll(".drop--beeld").forEach(function (vak) {
      var kiezer = vak.querySelector("input[type='file']");
      var leegStand = vak.classList.contains("drop--filled");

      ["dragenter", "dragover"].forEach(function (t) {
        vak.addEventListener(t, function (e) { e.preventDefault(); vak.classList.add("is-over"); });
      });
      ["dragleave", "drop"].forEach(function (t) {
        vak.addEventListener(t, function (e) { e.preventDefault(); vak.classList.remove("is-over"); });
      });
      vak.addEventListener("drop", function (e) { toonBeeld(vak, e.dataTransfer.files[0]); });

      vak.addEventListener("click", function (e) {
        if (e.target.closest("[data-beeld-kies]")) { kiezer.click(); return; }
        if (!e.target.closest("[data-beeld-weg]")) return;
        /* Terug naar wat er stond voordat je koos. */
        vak.querySelector(".drop__beeld").hidden = true;
        vak.querySelector(".drop__beeld img").removeAttribute("src");
        vak.querySelector(".drop__empty").hidden = false;
        vak.classList.toggle("drop--filled", leegStand);
        kiezer.value = "";
        beeldGewijzigd(vak);
      });

      kiezer.addEventListener("change", function () { toonBeeld(vak, kiezer.files[0]); });
    });

    /* ---- Faq: een lijst vragen, en een ervan open ------------------------
       De volgorde sleep je met dezelfde greep als een gerecht; dat regelt de
       sleepcode verderop. Hier gaat het om welke vraag openstaat, wat erin
       staat en in welke taal. Elke vraag draagt zijn eigen tekst in beide
       talen op de regel zelf, zodat de lijst en de velden niet uit elkaar
       kunnen lopen. */
    (function () {
      var kaart = storeView.querySelector('[data-store-view="faq"]');
      if (!kaart) return;

      var lijst = kaart.querySelector("#faq-list");
      var kopVeld = kaart.querySelector("#faq-title");
      var vraagVeld = kaart.querySelector("#faq-q");
      var antwoordVeld = kaart.querySelector("#faq-a");
      var taal = "en";
      var kopTekst = { en: kopVeld.value, nl: kopVeld.dataset.nl || "" };
      var open = null;

      /* De sectie op de site laat er drie zien; onder dat aantal valt er niets
         meer weg te halen, en dan staat de prullenbak er dus ook niet. */
      var MINIMUM = 3;

      function zetMinimum() {
        lijst.toggleAttribute("data-minimum", lijst.querySelectorAll(".faqrow").length <= MINIMUM);
      }

      function sleutels() {
        return taal === "nl" ? ["nlQ", "nlA"] : ["enQ", "enA"];
      }

      /* Een vraag zonder tekst in deze taal is nog niet leeg: hij bestaat,
         maar in de andere taal. Dan hoort er iets te staan waar je hem aan
         herkent. */
      function naamVan(rij) {
        return rij.dataset[sleutels()[0]] || "Untitled question";
      }

      function zetNamen() {
        lijst.querySelectorAll(".faqrow").forEach(function (rij) {
          rij.querySelector(".faqrow__pick").textContent = naamVan(rij);
        });
      }

      /* Wat in de velden staat hoort bij de vraag die openstaat; voordat er
         iets anders komt leggen we het terug. */
      function bewaarOpen() {
        if (!open || !open.isConnected) return;
        var s = sleutels();
        open.dataset[s[0]] = vraagVeld.value;
        open.dataset[s[1]] = antwoordVeld.value;
        open.querySelector(".faqrow__pick").textContent = naamVan(open);
      }

      function toonOpen() {
        var s = sleutels();
        vraagVeld.value = open ? (open.dataset[s[0]] || "") : "";
        antwoordVeld.value = open ? (open.dataset[s[1]] || "") : "";
        vraagVeld.disabled = antwoordVeld.disabled = !open;
      }

      function kies(rij) {
        if (rij === open) return;
        bewaarOpen();
        open = rij;
        lijst.querySelectorAll(".faqrow").forEach(function (r) {
          r.classList.toggle("is-active", r === open);
        });
        toonOpen();
      }

      function wisselTaal(nieuw) {
        if (nieuw === taal) return;
        bewaarOpen();
        kopTekst[taal] = kopVeld.value;
        taal = nieuw;
        kopVeld.value = kopTekst[taal];
        kaart.querySelectorAll("[data-faq-lang]").forEach(function (knop) {
          var aan = knop.dataset.faqLang === taal;
          knop.classList.toggle("is-active", aan);
          knop.setAttribute("aria-pressed", String(aan));
        });
        zetNamen();
        toonOpen();
      }

      kaart.addEventListener("click", function (e) {
        var taalKnop = e.target.closest("[data-faq-lang]");
        if (taalKnop) { wisselTaal(taalKnop.dataset.faqLang); return; }

        var weg = e.target.closest("[data-faq-del]");
        if (weg) {
          if (lijst.querySelectorAll(".faqrow").length <= MINIMUM) return;
          var rij = weg.closest(".faqrow");
          var naam = naamVan(rij);
          /* De vraag die je weghaalt kan degene zijn die openstaat; dan gaat
             de eerstvolgende open, zodat de velden niet leeg achterblijven. */
          var volgende = rij.nextElementSibling || rij.previousElementSibling;
          rij.remove();
          if (open === rij) { open = null; kies(volgende); }
          if (!open) toonOpen();
          zetMinimum();
          markUnsaved("Online store");
          showToast(naam + " removed");
          return;
        }

        var pick = e.target.closest(".faqrow__pick");
        if (pick) { kies(pick.closest(".faqrow")); return; }

        if (e.target.closest("[data-faq-add]")) {
          var nieuw = lijst.firstElementChild.cloneNode(true);
          ["enQ", "enA", "nlQ", "nlA"].forEach(function (s) { nieuw.dataset[s] = ""; });
          nieuw.classList.remove("is-active");
          lijst.appendChild(nieuw);
          kies(nieuw);
          zetNamen();
          zetMinimum();
          markUnsaved("Online store");
          vraagVeld.focus();
        }
      });

      /* Tikken in het veld verandert meteen de naam in de lijst: anders zie je
         pas bij het wisselen van vraag wat je hebt geschreven. */
      kaart.addEventListener("input", function (e) {
        if (e.target === vraagVeld || e.target === antwoordVeld) bewaarOpen();
      });

      open = lijst.querySelector(".faqrow.is-active") || lijst.querySelector(".faqrow");
      if (open) open.classList.add("is-active");
      zetNamen();
      zetMinimum();
      toonOpen();
    })();

    /* Wijzigen hier zet dezelfde savebar in de header aan als de settings;
       zoeken en filteren hier net zo min als daar. */
    function storeWijziging(e) {
      if (zoekGebaar(e)) return;
      markUnsaved("Online store");
    }
    storeView.addEventListener("input", storeWijziging);
    storeView.addEventListener("change", storeWijziging);
  }

  /* ---- Openingstijden: diensten per dag, en de gesloten-stand ------------- */
  var hoursView = document.querySelector('[data-set-view="hours"]');

  if (hoursView) {
    /* Het formulier van een dag staat in zijn eigen vakje, of in het venster
       zolang je het wijzigt. Alles wat erin zit zoek je daarom hier op. */
    function dagVorm(rij) {
      if (dagOpen === rij) {
        var open = dagPlek.querySelector(".rev__form");
        if (open) return open;
      }
      return rij.querySelector(".rev__form");
    }

    /* Een dag heeft een dienst, of twee: een lunchdienst en een avonddienst.
       Dezelfde tekst voegt de tweede toe en haalt hem weer weg, zodat er geen
       los prullenbakje naast de tijden hoeft te staan. */
    function syncShifts(rij) {
      var vorm = dagVorm(rij);
      var knop = vorm.querySelector(".shift__toggle");
      if (knop) knop.textContent = vorm.querySelectorAll(".shift").length > 1 ? "Remove extra shift" : "Add shift";
    }

    /* Sluiten kan niet vóór openen. De melding hangt onder de dienst en niet
       in het veld: daar paste alleen een teken, en dat zei niet wát er mis
       was. Tijden zijn "HH:MM", dus tekstvergelijking is chronologisch. */
    var foutId = 0;
    function valideerShift(shift) {
      var velden = shift.querySelectorAll(".time");
      if (velden.length < 2) return;

      var eind = velden[1];
      var fout = velden[0].value && eind.value && eind.value <= velden[0].value;
      var melding = shift.nextElementSibling;
      if (melding && !melding.classList.contains("shift__error")) melding = null;

      eind.classList.toggle("time--error", !!fout);

      if (!fout) {
        if (melding) melding.remove();
        eind.removeAttribute("aria-invalid");
        eind.removeAttribute("aria-describedby");
        return;
      }

      if (!melding) {
        melding = document.createElement("p");
        melding.className = "shift__error";
        melding.id = "hours-err-" + (++foutId);
        melding.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-warning"/></svg>' +
          "Closing time must be later than the opening time.";
        shift.after(melding);
      }
      eind.setAttribute("aria-invalid", "true");
      eind.setAttribute("aria-describedby", melding.id);
    }

    /* De samenvatting is wat je van een dichtgeklapte dag ziet. Alleen de
       mobiele CSS toont hem; hier staat wat erin komt. */
    function syncSamenvatting(rij) {
      var sum = rij.querySelector(".hrow__sum");
      if (!sum) return;
      if (rij.classList.contains("is-off")) { sum.textContent = "Closed"; return; }
      var delen = [];
      dagVorm(rij).querySelectorAll(".shift").forEach(function (shift) {
        var velden = shift.querySelectorAll(".time");
        if (velden.length === 2) delen.push(velden[0].value + " - " + velden[1].value);
      });
      sum.textContent = delen.join("  ·  ");
    }

    /* De schakelaar zet de dag aan of uit: de tijden verdwijnen dan en er
       staat closed, en de regel erboven zegt Closed. */
    function setDagOpen(rij, open) {
      var vorm = dagVorm(rij);
      rij.classList.toggle("is-off", !open);
      vorm.querySelector(".shifts").hidden = !open;
      var stand = vorm.querySelector("[data-day-state]");
      if (stand) stand.textContent = open ? "Open" : "Closed";
      syncSamenvatting(rij);
    }

    /* Een dag wijzig je in een venster. Het formulier zelf blijft hetzelfde
       stuk HTML: het verhuist naar het venster zolang het open staat en gaat
       daarna terug naar zijn eigen vakje. Zo staat elk veld maar op één plek
       beschreven, en werken dezelfde handlers hieronder gewoon door. */
    var dagVenster = document.getElementById("day-dialog");
    var dagPlek = document.getElementById("day-dialog-body");
    var dagOpen = null;   /* de dag die nu open staat */
    var dagKopie = null;  /* hoe het formulier erbij stond voordat je begon */

    function openDag(rij) {
      var form = rij.querySelector(".rev__form");
      dagKopie = form.innerHTML;
      dagOpen = rij;
      document.getElementById("day-dialog-title").textContent =
        rij.querySelector(".rev__title").textContent;
      var stand = form.querySelector("[data-day-state]");
      if (stand) stand.textContent = form.querySelector(".switch input").checked ? "Open" : "Closed";
      form.hidden = false;
      /* Opslaan kan pas als er iets te bewaren is. */
      form.querySelector(".rev__save").disabled = true;
      dagPlek.appendChild(form);
      dagVenster.hidden = false;
    }

    /* Terug naar het vakje. Met herstel true komt de tekst terug zoals hij
       was, zodat Cancel en het kruisje hetzelfde doen. */
    function sluitDag(herstel) {
      if (!dagOpen) return;
      var form = dagPlek.querySelector(".rev__form");
      if (form) {
        if (herstel && dagKopie !== null) form.innerHTML = dagKopie;
        form.hidden = true;
        dagOpen.appendChild(form);
      }
      var schakelaar = dagOpen.querySelector(".switch input");
      if (schakelaar) dagOpen.classList.toggle("is-off", !schakelaar.checked);
      syncSamenvatting(dagOpen);
      syncShifts(dagOpen);
      dagVenster.hidden = true;
      dagOpen = null;
      dagKopie = null;
    }

    document.addEventListener("click", function (e) {
      if (e.target.closest("[data-day-edit]")) {
        openDag(e.target.closest(".hrow"));
        return;
      }
      if (e.target.closest("[data-day-close]")) sluitDag(true);
    });
    hoursView.addEventListener("click", function (e) {
      /* Het formulier staat tijdens het wijzigen in het venster en niet meer
         in zijn eigen rij; dan wijst dagOpen de weg. */
      var rij = e.target.closest(".hrow") || dagOpen;
      if (!rij) return;

      if (e.target.closest(".rev__cancel")) { sluitDag(true); return; }

      if (e.target.closest(".rev__save")) {
        sluitDag(false);
        showToast(rij.querySelector(".rev__title").textContent + " saved");
        return;
      }
      if (e.target.closest(".shift__toggle")) {
        var vorm = dagVorm(rij);
        var alle = vorm.querySelectorAll(".shift");

        /* Staat er al een tweede dienst, dan haalt dezelfde tekst hem weg. */
        if (alle.length > 1) {
          var weg = alle[alle.length - 1];
          var fout = weg.nextElementSibling;
          if (fout && fout.classList.contains("shift__error")) fout.remove();
          weg.remove();
          syncShifts(rij);
          zetOpslaanKlaar(rij);
          return;
        }

        /* Niet .shift:last-child: onder de laatste dienst kan een foutmelding
           staan, en die is dan het laatste kind. */
        var laatste = alle[alle.length - 1];
        var kopie = laatste.cloneNode(true);
        /* De foutstaat hoort bij die ene waarde, niet bij een nieuwe dienst. */
        kopie.querySelectorAll(".time").forEach(function (veld) {
          veld.classList.remove("time--error");
          veld.removeAttribute("aria-invalid");
          veld.removeAttribute("aria-describedby");
        });
        /* Onderaan, dus onder de tekst die hem toevoegde: zo staat de tweede
           dienst waar je hem verwacht en niet boven de knop. */
        laatste.closest(".shifts").appendChild(kopie);
        /* De kopie draagt dezelfde tijden, dus geldt dezelfde toets. */
        valideerShift(kopie);
        syncShifts(rij);
        zetOpslaanKlaar(rij);
      }
    });

    /* Alles wat je in het formulier doet maakt opslaan mogelijk: een andere
       tijd, de schakelaar, of een dienst erbij of eraf. */
    function zetOpslaanKlaar(rij) {
      var knop = rij && dagVorm(rij).querySelector(".rev__save");
      if (knop) knop.disabled = false;
    }

    hoursView.addEventListener("change", function (e) {
      /* Tijdens het wijzigen staat het formulier in het venster, dus buiten
         de rij; dagOpen wijst dan de weg. */
      var rij = e.target.closest(".hrow") || dagOpen;
      if (!rij) return;
      if (e.target.matches(".switch input")) setDagOpen(rij, e.target.checked);
      zetOpslaanKlaar(rij);
    });

    hoursView.addEventListener("input", function (e) {
      var shift = e.target.closest(".shift");
      if (shift) valideerShift(shift);
      zetOpslaanKlaar(e.target.closest(".hrow") || dagOpen);
    });

    /* De schakelaar in de kop zet het hele kanaal aan of uit. De dagen blijven
       staan, maar je kunt er niets mee zolang je geen bezorging of afhaal
       aanbiedt. */
    hoursView.addEventListener("change", function (e) {
      if (!e.target.matches("[data-hours-on]")) return;
      var kaart = e.target.closest(".card");
      var lijst = kaart.querySelector(".hours");
      lijst.classList.toggle("is-off", !e.target.checked);
      var naam = kaart.querySelector(".acct__name").textContent.toLowerCase();
      showToast(e.target.checked ? "Orders are open for " + naam.replace(" hours", "")
                                 : "No orders for " + naam.replace(" hours", ""));
    });

    /* De tijden op de dichte regel komen uit de velden eronder. */
    hoursView.querySelectorAll(".hrow").forEach(function (rij) {
      syncSamenvatting(rij);
      /* Een dag die al twee diensten heeft, begint met Remove shift. */
      syncShifts(rij);
    });
    hoursView.querySelectorAll(".shift").forEach(valideerShift);
  }

  /* ---- Inklapbare kaartsecties ------------------------------------------- */
  /* Een .cardhead klapt in wat zijn aria-controls aanwijst. Gedelegeerd, dus
     het werkt ook voor secties die later in de HTML bijkomen. */
  document.addEventListener("click", function (e) {
    var kop = e.target.closest(".cardhead");
    if (!kop) return;
    /* De schakelaar in de kop zet het kanaal aan of uit; dat is iets anders
       dan de sectie open- of dichtklappen. */
    if (e.target.closest(".switch")) return;
    /* Staat er een knop in de kop, dan draagt die de stand. */
    var stuur = kop.querySelector("[aria-controls]") || kop;
    var open = stuur.getAttribute("aria-expanded") === "true";
    stuur.setAttribute("aria-expanded", open ? "false" : "true");
    var doel = document.getElementById(stuur.getAttribute("aria-controls"));
    if (doel) doel.hidden = open;
  });

  /* ---- Loyalty: het voorbeeld volgt het gekozen percentage ---------------- */
  var loyaltyView = document.querySelector('[data-view="loyalty"]');

  if (loyaltyView) {
    /* De puntenaantallen liggen vast; wat ze waard zijn volgt het percentage.
       1 punt per 0,01 EUR besteed, dus 2.500 punten is 25 EUR besteed, en
       bij 3% levert dat 0,75 EUR korting op. */
    var PUNTEN = [2500, 5000, 10000, 15000];
    var pctLabel = document.getElementById("loyalty-pct");
    var tegels   = document.getElementById("loyalty-tiles");

    function toonVoorbeeld(pct) {
      pctLabel.textContent = pct + "%";
      tegels.querySelectorAll(".tile").forEach(function (tegel, i) {
        var punten = PUNTEN[i];
        var euro = punten * 0.01 * pct / 100;
        tegel.querySelector(".tile__value").textContent =
          "€ " + euro.toFixed(2).replace(".", ",");
        tegel.querySelector(".tile__meta").firstChild.nodeValue =
          punten.toLocaleString("nl-NL") + " ";
      });
    }

    loyaltyView.addEventListener("change", function (e) {
      if (e.target.name === "redemption") toonVoorbeeld(Number(e.target.value));
      markUnsaved("Loyalty");
    });
    /* Bij het laden al volgens de keuze die aanstaat. */
    var gekozenPct = loyaltyView.querySelector('input[name="redemption"]:checked');
    if (gekozenPct) toonVoorbeeld(Number(gekozenPct.value));

  }

  /* Wegklikbare meldingen, waar ze ook staan: de knop noemt het id van het
     blok dat moet verdwijnen. */
  document.addEventListener("click", function (e) {
    var knop = e.target.closest("[data-dismiss]");
    if (!knop) return;
    var doel = document.getElementById(knop.dataset.dismiss);
    if (doel) doel.hidden = true;
  });

  /* ---- Productenlijst: groepen klappen los van elkaar open ----------------
     Alleen de menukaart: bij de bestellingen is de kop van een status een
     opschrift, geen knop. */
  document.querySelectorAll('[data-view="products"] .panel, [data-view="choices"] .panel, #pick-body').forEach(function (productPanel) {
    productPanel.addEventListener("click", function (e) {
      var kop = e.target.closest(".group__head");
      /* De knop met de gerechten en de knoppen rechts zitten in dezelfde
         balk, maar klappen hem niet open of dicht. */
      if (!kop || e.target.closest("[data-used], .gacts")) return;
      var groep = kop.closest(".group");
      var open = !groep.classList.contains("is-open");
      groep.classList.toggle("is-open", open);
      kop.setAttribute("aria-expanded", String(open));
    });
  });

  /* ---- Producten slepen om de volgorde te bepalen ------------------------
     Pointer-events in plaats van HTML5 drag-and-drop: dat laatste doet op
     touch niets. Beweging en loslaten luisteren op het venster, zodat slepen
     doorgaat ook buiten de rij. De nieuwe plek volgt uit de middens van de
     andere rijen, gemeten zonder transform: rijen die nog opzij glijden
     zouden de gesleepte rij anders heen en weer laten springen. De rij die je
     vasthebt zweeft los met een schaduw; een grijs vak op ware grootte laat
     zien waar hij landt.

     Een nieuwe volgorde gaat niet vanzelf live. Wijkt hij af van wat bewaard
     is, dan komt de savebar; terugslepen naar de bewaarde volgorde haalt hem
     weer weg, en Discard zet elke rij terug. */
  var sorteerLijsten = document.querySelectorAll('[data-view="products"] .group__list, [data-view="choices"] .group__list, [data-view="categories"] .group__list');
  var bewaardeVolgorde = new Map();
  var rustig = window.matchMedia("(prefers-reduced-motion: reduce)");

  function legVolgordeVast() {
    sorteerLijsten.forEach(function (l) { bewaardeVolgorde.set(l, [].slice.call(l.children)); });
  }
  function volgordeGewijzigd() {
    return [].some.call(sorteerLijsten, function (l) {
      var bewaard = bewaardeVolgorde.get(l);
      return [].some.call(l.children, function (li, i) { return li !== bewaard[i]; });
    });
  }
  legVolgordeVast();

  /* ---- Vooruit bestellen ---------------------------------------------------
     De dagen en tijden doen alleen mee als vooruit bestellen aanstaat; uit
     verdwijnen ze, en aan staan ze er weer zoals ze waren. */
  var voorAan = document.getElementById("preorder-on");
  var voorVak = document.getElementById("preorder-body");
  if (voorAan && voorVak) {
    var zetVoorVak = function () { voorVak.hidden = !voorAan.checked; };
    voorAan.addEventListener("change", zetVoorVak);
    zetVoorVak();
  }

  /* Een venster zet de cursor in het eerste veld, maar alleen met een muis:
     op een telefoon springt dan het toetsenbord open, schuiven de knoppen
     eronder weg en gaat de eerste tik op Cancel of Save op aan het
     toetsenbord sluiten. */
  /* Drie standen voor wat er op de menukaart staat: Active is te zien en te
     bestellen, Draft is nog niet te zien, Paused staat er wel maar is even
     niet te bestellen. Elke plek die een merkje zet, leest de stand hier. */
  var STANDNAAM = { active: "Active", draft: "Draft", paused: "Paused" };
  function standVan(waarde) {
    return /draft/i.test(waarde) ? "draft" : /paused/i.test(waarde) ? "paused" : "active";
  }

  var metMuis = window.matchMedia("(hover: hover) and (pointer: fine)");
  function zetCursor(veld) {
    if (metMuis.matches) setTimeout(function () { veld.focus(); }, 0);
  }
  /* Bewaren kan pas met een naam: zolang het veld leeg is staat de knop
     uit. De terugkeerwaarde zet de knop bij het openen van het venster. */
  function naamVerplicht(veld, knop) {
    function zet() { knop.disabled = !veld.value.trim(); }
    veld.addEventListener("input", zet);
    return zet;
  }

  /* ---- Eerst vragen, dan weghalen ----------------------------------------
     Eén venster voor elke vraag op de menukaart. vraag() zet er de titel, de
     zin en de knop in en voert actie pas uit na die knop. Zonder knop is het
     een melding: alleen OK, en er gebeurt niets. */
  var vraagVenster = document.getElementById("confirm-dialog");
  var vraagActie = null;

  function vraag(opties) {
    document.getElementById("confirm-title").textContent = opties.titel;
    document.getElementById("confirm-lead").textContent = opties.tekst;
    var ga = document.getElementById("confirm-go");
    var terug = document.getElementById("confirm-cancel");
    ga.hidden = !opties.knop;
    ga.textContent = opties.knop || "";
    terug.textContent = opties.knop ? "Cancel" : "OK";
    vraagActie = opties.actie || null;
    vraagVenster.hidden = false;
  }

  if (vraagVenster) {
    document.getElementById("confirm-go").addEventListener("click", function () {
      vraagVenster.hidden = true;
      if (vraagActie) vraagActie();
      vraagActie = null;
    });
  }

  /* ---- Categorieen aanmaken en bewerken ----------------------------------
     Een klik op een regel opent het venster met wat er staat; Add
     category rechtsboven opent het leeg. De Nederlandse naam en de twee
     omschrijvingen staan op de regel zelf, in data-nl, data-desc en
     data-desc-nl. Het getal achter de naam is het aantal gerechten en blijft
     staan. */
  var catVenster = document.getElementById("cat-dialog");

  if (catVenster) {
    var catVelden = {
      naam: document.getElementById("cat-name"),
      naamNl: document.getElementById("cat-name-nl"),
      uitleg: document.getElementById("cat-desc"),
      uitlegNl: document.getElementById("cat-desc-nl")
    };
    var catFout = document.getElementById("cat-name-error");
    var zetCatKnop = naamVerplicht(document.getElementById("cat-name"), document.getElementById("cat-save"));
    var catLijst = document.querySelector('[data-view="categories"] .group__list');
    var catRij = null;

    function catNaam(rij) {
      return rij.querySelector(".prod__name").firstChild.textContent.trim();
    }

    function openCategorie(rij) {
      catRij = rij;
      document.getElementById("cat-title").textContent = rij ? "Edit category" : "Create new category";
      document.getElementById("cat-more").hidden = !rij;
      catVelden.naam.value = rij ? catNaam(rij) : "";
      catVelden.naamNl.value = rij ? rij.dataset.nl || "" : "";
      catVelden.uitleg.value = rij ? rij.dataset.desc || "" : "";
      catVelden.uitlegNl.value = rij ? rij.dataset.descNl || "" : "";
      catFout.hidden = true;
      catVelden.naam.classList.remove("input--error");
      catVenster.hidden = false;
      zetCatKnop();
      zetCursor(catVelden.naam);
    }

    document.addEventListener("click", function (e) {
      /* De hele regel opent de categorie, net als een keuze; de greep
         sleept alleen. Weghalen zit achter de drie puntjes in het venster. */
      var regel = e.target.closest('[data-view="categories"] .prod');
      if (regel && !e.target.closest(".prod__handle")) { openCategorie(regel); return; }
      var weg = e.target.closest("[data-cat-del]");
      if (weg && catRij) {
        var rij = catRij;
        catVenster.hidden = true;
        var naam = catNaam(rij);
        /* Een categorie met gerechten erin gaat niet weg: die gerechten
           zouden nergens meer staan. Dan eerst een melding. */
        var teller = rij.querySelector(".prod__count");
        var aantal = teller ? parseInt(teller.textContent.replace(/\D/g, ""), 10) || 0 : 0;
        if (aantal) {
          vraag({
            titel: "Category still has products",
            tekst: "Delete is possible when you remove all products from " + naam + ". It still has " +
              aantal + (aantal === 1 ? " product" : " products") + "; move them to another category or delete them first."
          });
          return;
        }
        vraag({
          titel: "Delete category?",
          tekst: naam + " will be deleted. This can’t be undone.",
          knop: "Delete category",
          actie: function () {
            var vast = bewaardeVolgorde.get(rij.parentElement);
            if (vast && vast.indexOf(rij) !== -1) vast.splice(vast.indexOf(rij), 1);
            rij.remove();
            showToast(naam + " deleted");
          }
        });
      }
    });
    document.getElementById("page-action").addEventListener("click", function () {
      if (!document.querySelector('[data-view="categories"]').hidden) openCategorie(null);
    });

    document.getElementById("cat-save").addEventListener("click", function () {
      var naam = catVelden.naam.value.trim();
      catFout.hidden = !!naam;
      catVelden.naam.classList.toggle("input--error", !naam);
      if (!naam) { catVelden.naam.focus(); return; }

      var nieuw = !catRij;
      var rij = catRij;
      if (nieuw) {
        /* Een nieuwe categorie heeft nog geen gerechten en staat onderaan. */
        rij = document.createElement("li");
        rij.className = "prod prod--keuze";
        rij.innerHTML = '<span class="prod__handle"><svg class="icon" aria-hidden="true"><use href="#i-drag"/></svg></span>' +
          '<span class="prod__name"> <span class="prod__count">(0)</span></span>' +
          '<span class="badge badge--active">Active</span>';
        catLijst.appendChild(rij);
        /* Een nieuwe regel is bewaard; hij hoort geen savebar op te roepen. */
        var bewaard = bewaardeVolgorde.get(catLijst);
        if (bewaard) bewaard.push(rij);
      }
      rij.querySelector(".prod__name").firstChild.textContent = naam + " ";
      [["nl", catVelden.naamNl], ["desc", catVelden.uitleg], ["descNl", catVelden.uitlegNl]].forEach(function (paar) {
        var waarde = paar[1].value.trim();
        if (waarde) rij.dataset[paar[0]] = waarde; else delete rij.dataset[paar[0]];
      });
      catVenster.hidden = true;
      showToast(nieuw ? naam + " created" : naam + " saved");
    });

    catVelden.naam.addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); document.getElementById("cat-save").click(); }
    });
  }

  /* ---- Keuzegroepen aanmaken, instellen en aanvullen ---------------------
     Add group rechtsboven opent het venster leeg; Edit group onder de drie
     puntjes in de kop opent het met wat er staat, en Add choice in dat menu
     zet er een keuze bij. Een klik op een keuze opent hem, met Delete
     onderin het venster. De stand van een groep staat op de groep zelf: data-nl
     (de Nederlandse naam), data-need (required of optional), data-min en
     data-max. */
  var groepVenster = document.getElementById("cgroup-dialog");
  var nieuwVenster = document.getElementById("cnew-dialog");

  if (groepVenster && nieuwVenster) {
    var groepNaam = document.getElementById("cgroup-name");
    var groepNaamNl = document.getElementById("cgroup-name-nl");
    var groepFout = document.getElementById("cgroup-name-error");
    var zetGroepKnop = naamVerplicht(document.getElementById("cgroup-name"), document.getElementById("cgroup-save"));
    var verplicht = document.getElementById("cgroup-required");
    var minRegel = document.getElementById("cgroup-min-row");
    var minInvoer = document.getElementById("cgroup-min");
    var minFout = document.getElementById("cgroup-min-error");
    var maxInvoer = document.getElementById("cgroup-max");
    var nieuwNaam = document.getElementById("cnew-name");
    var nieuwFout = document.getElementById("cnew-name-error");
    var zetKeuzeKnop = naamVerplicht(document.getElementById("cnew-name"), document.getElementById("cnew-save"));
    var prijsBezorg = document.getElementById("cnew-price-delivery");
    var prijsAfhaal = document.getElementById("cnew-price-takeaway");
    var statiegeld = document.getElementById("cnew-deposit");
    var nieuwStatus = document.getElementById("cnew-status");
    var keuzePanel = document.querySelector('[data-view="choices"] .panel');
    /* De groep die je bewerkt; null bij een nieuwe groep. */
    var bezig = null;

    function zetFout(veld, fout, aan) {
      fout.hidden = !aan;
      veld.classList.toggle("input--error", aan);
    }
    /* Het minimum blijft staan maar doet alleen mee als kiezen verplicht is;
       aanzetten vult er een in, want verplicht betekent minstens een. */
    function zetMinRegel() {
      minRegel.classList.toggle("is-uit", !verplicht.checked);
      minInvoer.disabled = !verplicht.checked;
      minInvoer.placeholder = verplicht.checked ? "1" : "None";
      /* Verplicht kies je uit choices; zonder verplichting zijn het add-ons,
         options. Het woord in de velden volgt dat. */
      groepVenster.querySelectorAll(".cgroup__nums .infield__after").forEach(function (w) {
        w.textContent = verplicht.checked ? "choices" : "options";
      });
      if (!verplicht.checked) { minInvoer.value = ""; zetFout(minInvoer, minFout, false); }
      else if (!minInvoer.value) minInvoer.value = 1;
    }

    function openGroep(groep) {
      bezig = groep;
      document.getElementById("cgroup-title").textContent = groep ? "Edit group" : "Create new group";
      groepNaam.value = groep ? groep.querySelector(".group__name").textContent : "";
      groepNaamNl.value = groep ? groep.dataset.nl || "" : "";
      verplicht.checked = !!groep && groep.dataset.need === "required";
      minInvoer.value = groep && groep.dataset.min ? groep.dataset.min : "";
      maxInvoer.value = groep && groep.dataset.max ? groep.dataset.max : "";
      zetFout(groepNaam, groepFout, false);
      zetMinRegel();
      groepVenster.hidden = false;
      zetGroepKnop();
      zetCursor(groepNaam);
    }

    /* Add group staat alleen op de pagina Choices Menu op deze knop. */
    document.getElementById("page-action").addEventListener("click", function () {
      if (!document.querySelector('[data-view="choices"]').hidden) openGroep(null);
    });

    /* Een keuze toevoegen of bewerken gaat door hetzelfde venster. keuzeRij
       is de regel die je bewerkt; null bij een nieuwe keuze. */
    var keuzeRij = null;

    /* Een verplichte groep heeft choices, een vrije groep options (add-ons).
       Het menu en het venster noemen ze zo. */
    function woordVan(groep) {
      return groep.dataset.need === "required" ? "choice" : "option";
    }
    function zetToevoegLabel(groep) {
      var item = groep.querySelector("[data-group-add]");
      if (item) item.lastChild.textContent = "Add " + woordVan(groep);
    }
    document.querySelectorAll('[data-view="choices"] .group').forEach(zetToevoegLabel);

    function openKeuze(groep, rij) {
      bezig = groep;
      keuzeRij = rij;
      var groepNaam = groep.querySelector(".group__name").textContent;
      var woord = woordVan(groep);
      document.getElementById("cnew-title").textContent = (rij ? "Edit " : "Add ") + woord;
      document.getElementById("cnew-save").textContent = rij ? "Save" : "Add " + woord;
      document.getElementById("cnew-more").hidden = !rij;
      document.querySelector("#cnew-del span").textContent = "Delete " + woord;
      document.querySelector("#cnew-dup span").textContent = "Duplicate " + woord;
      document.getElementById("cnew-lead").textContent = rij ? "Part of " + groepNaam + "."
        : "The " + woord + " is added at the bottom of " + groepNaam + ".";
      nieuwNaam.value = rij ? rij.querySelector(".prod__name").textContent : "";
      document.getElementById("cnew-name-nl").value = rij ? rij.dataset.nl || "" : "";
      /* Een oudere keuze had een meerprijs; die geldt dan voor allebei. */
      prijsBezorg.value = rij ? rij.dataset.priceDelivery || rij.dataset.price || "" : "";
      prijsAfhaal.value = rij ? rij.dataset.priceTakeaway || rij.dataset.price || "" : "";
      statiegeld.value = rij && rij.dataset.deposit ? rij.dataset.deposit : "None";
      nieuwStatus.value = rij ? standVan(rij.querySelector(".badge").textContent) : "active";
      zetFout(nieuwNaam, nieuwFout, false);
      nieuwVenster.hidden = false;
      zetKeuzeKnop();
      zetCursor(nieuwNaam);
    }

    document.addEventListener("click", function (e) {
      var plus = e.target.closest("[data-group-add]");
      if (plus) { openKeuze(plus.closest(".group"), null); return; }

      /* De drie puntjes in de kop: de groep bewerken of weghalen. Add choice
         in dat menu zet er een keuze bij. Het menu
         zelf gaat open en dicht via de gewone menucode. */
      var bewerk = e.target.closest("[data-group-edit]");
      if (bewerk) { openGroep(bewerk.closest(".group")); return; }
      var weg = e.target.closest("[data-group-del]");
      if (weg) {
        var groep = weg.closest(".group");
        var naam = groep.querySelector(".group__name").textContent;
        /* Wie hem gebruikt raakt hem kwijt; dat hoort in de vraag. */
        var gebruikt = groep.querySelector(".usedby");
        var aantal = gebruikt ? parseInt(gebruikt.textContent.replace(/\D/g, ""), 10) || 0 : 0;
        vraag({
          titel: "Delete group?",
          tekst: naam + " and its choices will be deleted" +
            (aantal ? ", and removed from the " + aantal + (aantal === 1 ? " product" : " products") + " that use it" : "") +
            ". This can’t be undone.",
          knop: "Delete group",
          actie: function () {
            groep.remove();
            showToast(naam + " deleted");
          }
        });
        return;
      }

      /* Een keuze in de lijst opent zichzelf; de greep sleept alleen. */
      var rij = e.target.closest('[data-view="choices"] .prod');
      if (rij && !e.target.closest(".prod__handle")) openKeuze(rij.closest(".group"), rij);
    });

    verplicht.addEventListener("change", function () {
      zetMinRegel();
      if (verplicht.checked) minInvoer.focus();
    });

    /* Een nieuwe groep: dezelfde kop als de andere, nog zonder keuzes en
       nog door geen enkel gerecht gebruikt. Hij komt onderaan en staat open,
       zodat je meteen ziet waar zijn keuzes komen. */
    function maakGroep() {
      var groep = document.createElement("div");
      groep.className = "group is-open";
      groep.dataset.noun = "choice";
      groep.innerHTML =
        '<div class="group__head">' +
          '<button class="group__open" type="button" aria-expanded="true">' +
            '<svg class="icon group__caret" aria-hidden="true"><use href="#i-chevron-right"/></svg>' +
            '<span class="group__label"><span class="group__name"></span><span class="group__req" title="Required" aria-label="Required">*</span></span>' +
          '</button>' +
          '<span class="gacts">' +
            '<span class="sort gmore"><button class="icon-btn sort__btn" type="button" aria-haspopup="true" aria-expanded="false" aria-label="Actions for this group"><svg class="icon" aria-hidden="true"><use href="#i-dots"/></svg></button>' +
              '<span class="sort__menu sort__menu--kort" role="menu" hidden>' +
                '<button class="sort__item" type="button" role="menuitem" data-group-edit><svg class="icon" aria-hidden="true"><use href="#i-edit"/></svg>Edit group</button>' +
                '<button class="sort__item" type="button" role="menuitem" data-group-add><svg class="icon" aria-hidden="true"><use href="#i-plus-circle"/></svg>Add choice</button>' +
                '<button class="sort__item sort__item--danger" type="button" role="menuitem" data-group-del><svg class="icon" aria-hidden="true"><use href="#i-trash"/></svg>Delete group</button>' +
              '</span></span>' +
          '</span>' +
        '</div>' +
        '<div class="group__panel"><div class="group__inner"><ul class="group__list"></ul></div></div>';
      keuzePanel.appendChild(groep);
      return groep;
    }

    document.getElementById("cgroup-save").addEventListener("click", function () {
      var naam = groepNaam.value.trim();
      var min = parseInt(minInvoer.value, 10);
      var max = parseInt(maxInvoer.value, 10);
      zetFout(groepNaam, groepFout, !naam);

      /* Moet de gast kiezen, dan minstens een; en nooit meer dan het maximum. */
      var minMelding = "";
      if (verplicht.checked && !(min >= 1)) minMelding = "Enter a minimum of at least 1.";
      else if (verplicht.checked && max >= 1 && min > max) minMelding = "The minimum can’t be higher than the maximum.";
      minFout.querySelector("span").textContent = minMelding;
      zetFout(minInvoer, minFout, !!minMelding);

      if (!naam) { groepNaam.focus(); return; }
      if (minMelding) { minInvoer.focus(); return; }

      var nieuw = !bezig;
      var groep = bezig || maakGroep();
      groep.querySelector(".group__name").textContent = naam;
      groep.dataset.nl = groepNaamNl.value.trim();
      groep.dataset.need = verplicht.checked ? "required" : "optional";
      zetToevoegLabel(groep);
      if (verplicht.checked) groep.dataset.min = min; else delete groep.dataset.min;
      if (max >= 1) groep.dataset.max = max; else delete groep.dataset.max;
      /* De knop met de gerechten noemt de groep bij naam. */
      var gebruik = groep.querySelector(".usedby");
      if (gebruik) gebruik.setAttribute("aria-label", gebruik.getAttribute("aria-label").replace(/use .*$/, "use " + naam));
      groepVenster.hidden = true;
      if (nieuw) groep.scrollIntoView({ block: "nearest", behavior: "smooth" });
      showToast(nieuw ? naam + " created" : naam + " saved");
    });

    document.getElementById("cnew-save").addEventListener("click", function () {
      var naam = nieuwNaam.value.trim();
      zetFout(nieuwNaam, nieuwFout, !naam);
      if (!naam) { nieuwNaam.focus(); return; }
      var concept = nieuwStatus.value === "draft";
      var li = keuzeRij;
      if (!li) {
        li = document.createElement("li");
        li.className = "prod prod--keuze";
        li.innerHTML = '<span class="prod__handle"><svg class="icon" aria-hidden="true"><use href="#i-drag"/></svg></span>' +
          '<span class="prod__name"></span><span class="badge"></span>';
        var lijst = bezig.querySelector(".group__list");
        lijst.appendChild(li);
        /* Een nieuwe keuze is bewaard; hij hoort niet als verschoven volgorde
           de savebar op te roepen. */
        var bewaard = bewaardeVolgorde.get(lijst);
        if (bewaard) bewaard.push(li);
        /* Een dichte groep gaat open, zodat je ziet waar hij terechtkwam. */
        bezig.classList.add("is-open");
      }
      li.querySelector(".prod__name").textContent = naam;
      var badge = li.querySelector(".badge");
      var keuzeStand = standVan(nieuwStatus.value);
      badge.className = "badge badge--" + keuzeStand;
      badge.textContent = STANDNAAM[keuzeStand];
      delete li.dataset.price;
      [["priceDelivery", prijsBezorg], ["priceTakeaway", prijsAfhaal], ["deposit", statiegeld],
       ["nl", document.getElementById("cnew-name-nl")]].forEach(function (paar) {
        var waarde = paar[1].value.trim();
        if (waarde && waarde !== "None") li.dataset[paar[0]] = waarde; else delete li.dataset[paar[0]];
      });
      nieuwVenster.hidden = true;
      showToast(keuzeRij ? naam + " saved" : naam + " added to " + bezig.querySelector(".group__name").textContent);
    });

    /* Weghalen kan alleen bij een bestaande keuze, vanuit het venster. Ook uit
       de bewaarde volgorde, anders ziet die een gat en komt de savebar. */
    document.getElementById("cnew-del").addEventListener("click", function () {
      if (!keuzeRij) return;
      var naam = keuzeRij.querySelector(".prod__name").textContent;
      var vast = bewaardeVolgorde.get(keuzeRij.parentElement);
      if (vast && vast.indexOf(keuzeRij) !== -1) vast.splice(vast.indexOf(keuzeRij), 1);
      keuzeRij.remove();
      keuzeRij = null;
      nieuwVenster.hidden = true;
      showToast(naam + " deleted");
    });

    /* Dupliceren zet een kopie direct onder het origineel, met dezelfde
       naam (met (copy) erachter) en meerprijs, op Draft: hij is meteen
       bewaard maar nog niet te zien. Het venster gaat dicht. */
    document.getElementById("cnew-dup").addEventListener("click", function () {
      if (!keuzeRij) return;
      var kopie = keuzeRij.cloneNode(true);
      var naam = keuzeRij.querySelector(".prod__name").textContent;
      kopie.querySelector(".prod__name").textContent = naam + " (copy)";
      if (kopie.dataset.nl) kopie.dataset.nl += " (kopie)";
      var merk = kopie.querySelector(".badge");
      merk.className = "badge badge--draft";
      merk.textContent = "Draft";
      var lijst = keuzeRij.parentElement;
      lijst.insertBefore(kopie, keuzeRij.nextSibling);
      var vast = bewaardeVolgorde.get(lijst);
      if (vast && vast.indexOf(keuzeRij) !== -1) vast.splice(vast.indexOf(keuzeRij) + 1, 0, kopie);
      nieuwVenster.hidden = true;
      showToast(naam + " (copy) saved as draft");
    });

    /* Enter in een veld doet wat de knop onderin doet. */
    [[groepVenster, "cgroup-save"], [nieuwVenster, "cnew-save"]].forEach(function (paar) {
      paar[0].addEventListener("keydown", function (e) {
        if (e.key === "Enter" && e.target.matches("input:not([type=radio])")) {
          e.preventDefault();
          document.getElementById(paar[1]).click();
        }
      });
    });
  }

  /* Rijen die van plek wisselen glijden erheen in plaats van te springen:
     eerst meten, dan verplaatsen, dan het verschil wegschuiven. */
  function glij(rijen, verplaats) {
    if (rustig.matches) { verplaats(); return; }
    var was = new Map();
    rijen.forEach(function (li) { was.set(li, li.getBoundingClientRect().top); });
    verplaats();
    rijen.forEach(function (li) {
      var dy = was.get(li) - li.getBoundingClientRect().top;
      if (!dy) return;
      li.style.transition = "none";
      li.style.transform = "translateY(" + dy + "px)";
      li.getBoundingClientRect();
      li.style.transition = "transform 160ms ease";
      li.style.transform = "";
    });
  }

  document.addEventListener("pointerdown", function (e) {
    var greep = e.target.closest(".prod__handle");
    if (!greep || e.button > 0) return;

    /* Een gerecht in de menukaart, of een keuzegroep bij een gerecht: dezelfde
       greep, dezelfde manier van slepen. */
    var rij = greep.closest(".prod, .row");
    if (!rij) return;
    var lijst = rij.parentElement;
    var vak = rij.getBoundingClientRect();
    /* Waar je de rij vastpakte, zodat hij niet naar de pointer toe springt. */
    var grip = e.clientY - vak.top;
    e.preventDefault();

    /* Het grijze vak houdt de plek vast waar de rij landt, op ware grootte.
       Van dezelfde soort als de rijen eromheen, anders klopt de lijst niet. */
    var plek = document.createElement(rij.tagName);
    plek.className = "prod-slot";
    plek.style.height = vak.height + "px";
    plek.setAttribute("aria-hidden", "true");
    lijst.insertBefore(plek, rij);

    /* De rij zelf zweeft boven de lijst en volgt de pointer. */
    rij.classList.add("is-floating");
    /* Een eindje naar rechts, zodat het grijze vak eronder zichtbaar blijft. */
    rij.style.left = (vak.left + 18) + "px";
    rij.style.top = vak.top + "px";
    rij.style.width = vak.width + "px";
    root.classList.add("is-sorting");

    function volgendeNaPlek() {
      var n = plek.nextElementSibling;
      return n === rij ? n.nextElementSibling : n;
    }

    function verplaats(ev) {
      rij.style.top = (ev.clientY - grip) + "px";

      /* Weggefilterde rijen tellen niet mee: daar kun je niet tussen landen. */
      var andere = [].slice.call(lijst.children).filter(function (li) {
        return li !== rij && li !== plek && !li.hidden && !li.hasAttribute("data-filtered");
      });
      /* Pointer en rijmiddens in dezelfde maat: vanaf de bovenkant van de
         lijst, zonder transform. */
      var y = ev.clientY - lijst.getBoundingClientRect().top;
      var voor = null;
      for (var i = 0; i < andere.length; i++) {
        var li = andere[i];
        if (y < li.offsetTop - lijst.offsetTop + li.offsetHeight / 2) { voor = li; break; }
      }
      if (volgendeNaPlek() === voor) return;

      var schuivers = [].slice.call(lijst.children).filter(function (li) { return li !== rij; });
      glij(schuivers, function () {
        if (voor) lijst.insertBefore(plek, voor); else lijst.appendChild(plek);
      });
    }

    function stop() {
      window.removeEventListener("pointermove", verplaats);
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);

      /* Neerzetten waar het grijze vak staat, en vanaf de zweefplek erheen glijden. */
      var zweefde = rij.getBoundingClientRect();
      lijst.insertBefore(rij, plek);
      plek.remove();
      rij.classList.remove("is-floating");
      rij.style.left = "";
      rij.style.top = "";
      rij.style.width = "";
      root.classList.remove("is-sorting");
      [].forEach.call(lijst.children, function (li) { li.style.transition = ""; li.style.transform = ""; });

      var nu = rij.getBoundingClientRect();
      var dx = zweefde.left - nu.left;
      var dy = zweefde.top - nu.top;
      if ((dx || dy) && !rustig.matches) {
        rij.style.transform = "translate(" + dx + "px, " + dy + "px)";
        rij.getBoundingClientRect();
        rij.style.transition = "transform 160ms ease";
        rij.style.transform = "";
        rij.addEventListener("transitionend", function klaar() {
          rij.style.transition = "";
          rij.removeEventListener("transitionend", klaar);
        });
      }

      /* Afwijkend van wat bewaard is: vragen om te bewaren. Terug op de
         bewaarde volgorde: niets te bewaren, dus de savebar weg. Alleen de
         menukaart kent een bewaarde volgorde; de keuzegroepen bij een gerecht
         horen bij het formulier met zijn eigen knoppen eronder. */
      if (!bewaardeVolgorde.has(lijst)) {
        /* Een lijst buiten de menukaart heeft geen bewaarde volgorde om mee
           te vergelijken; daar is verslepen gewoon een wijziging. */
        if (lijst.closest('[data-view="online-store"]')) markUnsaved("Online store");
        return;
      }
      if (volgordeGewijzigd()) {
        /* De melding na Save noemt waar de volgorde over ging. */
        var soort = lijst.closest('[data-view="choices"]') ? "Choice"
          : lijst.closest('[data-view="categories"]') ? "Category" : "Product";
        markUnsavedZin(soort + " order saved");
      } else hideSavebar();
    }

    window.addEventListener("pointermove", verplaats);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
  });

  /* Save legt de nieuwe volgorde vast; Discard zet elke rij terug waar hij stond. */
  savebar.addEventListener("click", function (e) {
    if (savebarEigenaar) return;
    var actie = e.target.closest("[data-save]");
    if (!actie) return;
    if (actie.dataset.save === "save") { legVolgordeVast(); return; }
    bewaardeVolgorde.forEach(function (rijen, lijst) {
      rijen.forEach(function (li) { lijst.appendChild(li); });
    });
  });

  /* Tabs zitten op meerdere plekken (producten, billing), dus één gedelegeerde
     afhandeling binnen de eigen .tabs-groep. */
  document.addEventListener("click", function (e) {
    var tab = e.target.closest(".tab");
    if (!tab) return;
    tab.closest(".tabs").querySelectorAll(".tab").forEach(function (t) { t.classList.remove("is-active"); });
    tab.classList.add("is-active");

    /* Een tab is een filter, geen etiket: de lijst volgt meteen. */
    var kop = tab.closest(".panel__head");
    if (kop) pasPaneelFilter(kop);
  });

  /* ---- Live bestellingen --------------------------------------------------
     Een paneel met groepen, net als de menukaart; bord en lijst naast elkaar
     bestaan niet meer. */
  var bord = document.getElementById("orders-panel");

  /* ---- Hoeveel lucht er nog is -------------------------------------------
     De stip voor de tijd zegt hoe krap een bestelling zit, gemeten aan de
     tijd waarop hij klaar moet zijn: de verwachte tijd bij zo snel mogelijk,
     de afgesproken tijd bij een geplande bestelling. In het echt komt NU van
     de klok; in deze opzet staat hij vast, anders zou een lijst met tijden
     van vanmiddag op elk ander moment alleen maar rood zijn.

     Een afgesproken tijd valt altijd op een kwartier — :00, :15, :30 of
     :45 — want zo kiest een klant hem. Een verwachte tijd komt uit de
     bereidtijd en wordt op vijf minuten afgerond, zodat de klant een tijd
     hoort die hij kan onthouden. Geen van beide valt dus op een losse
     minuut. */
  var NU = 17 * 60 + 35;

  function inMinuten(tijd) {
    var deel = /^(\d{1,2}):(\d{2})$/.exec(tijd || "");
    return deel ? Number(deel[1]) * 60 + Number(deel[2]) : null;
  }

  function zetStip(kaart) {
    var merk = kaart.querySelector(".ocard__badge");
    if (!merk) return;
    var doel = inMinuten(kaart.dataset.eta);
    var over = doel === null ? null : doel - NU;
    var soort = "far";
    if (over !== null) {
      if (over < 0) soort = "late";
      else if (over < 15) soort = "soon";
      else if (over < 45) soort = "ok";
    }
    merk.className = "badge ocard__badge ocard__badge--" + soort;
  }

  /* Binnen een status staat de krapste bestelling bovenaan: wie het eerst
     klaar moet zijn staat vooraan, en wie te laat is dus helemaal bovenaan.
     Per status apart, want een bestelling die net binnen is hoort niet tussen
     de bestellingen die al de deur uit gaan. (Een tijd na middernacht zou
     hier vooraan belanden; dat telt pas als de lijst over de dag heen loopt,
     en dan draagt een bestelling een datum in plaats van alleen een tijd.) */
  function sorteerOpTijd(groep) {
    var lijst = groep.querySelector(".group__list");
    if (!lijst) return;
    [].slice.call(lijst.querySelectorAll(".ocard"))
      .sort(function (a, b) {
        var ta = inMinuten(a.dataset.eta);
        var tb = inMinuten(b.dataset.eta);
        if (ta === null) return 1;
        if (tb === null) return -1;
        return ta - tb;
      })
      .forEach(function (kaart) { lijst.appendChild(kaart); });
  }

  /* Het aantal per status komt uit de regels zelf, zodat kop en lijst niet
     uit elkaar kunnen lopen. Het filter leest dat getal later terug, vandaar
     dat het ook als vaste waarde wordt vastgelegd. */
  function zetKolomTellers() {
    if (!bord) return;
    bord.querySelectorAll(".group[data-status]").forEach(function (groep) {
      var aantal = groep.querySelectorAll(".ocard").length;
      var teller = groep.querySelector(".group__count");
      if (!teller) return;
      var woord = groep.dataset.noun || "order";
      teller.textContent = aantal + " " + woord + (aantal === 1 ? "" : "s");
      teller.dataset.vast = teller.textContent;
    });
  }

  /* ---- Een bestelling een stap verder zetten ------------------------------
     De knop zegt waar de bestelling naartoe gaat, niet waar hij nu staat:
     vanuit New naar Kitchen, vanuit Kitchen naar Outgoing, en vanuit
     Outgoing het archief in. Het label komt uit de kaart zelf. */
  var VOLGENDE = { "new": "kitchen", kitchen: "outgoing", outgoing: "archief" };
  var STAPNAAM = { kitchen: "Kitchen", outgoing: "Outgoing", archief: "Archive" };
  /* De stap de keuken uit heet naar wat er dan gebeurt: een afhaalbestelling
     ligt klaar voor de klant, een bezorgbestelling gaat mee de deur uit. */
  var UITNAAM = { collection: "Ready for takeaway", delivery: "Move to delivery" };

  /* Hoe de volgende stap heet. De knop op de regel en de knop in het venster
     zeggen hetzelfde, dus het staat op een plek. */
  function stapNaam(kaart) {
    var doel = VOLGENDE[kaart.dataset.filter];
    if (!doel) return "";
    var eigen = doel === "outgoing" && UITNAAM[kaart.dataset.type];
    return eigen || STAPNAAM[doel];
  }

  function zetStapKnop(kaart) {
    var knop = kaart.querySelector(".rowact .btn--accent");
    if (!knop) return;
    var doel = VOLGENDE[kaart.dataset.filter];
    if (!doel) { knop.hidden = true; return; }
    knop.hidden = false;
    /* Alleen het tekstdeel vervangen; de chevron erachter blijft staan. */
    var naam = stapNaam(kaart);
    var eigen = naam !== STAPNAAM[doel];
    knop.firstChild.nodeValue = naam + " ";
    /* "Move to Ready for takeaway" leest nergens naar; die twee zeggen zelf al
       wat de knop doet. */
    knop.setAttribute("aria-label", eigen ? naam : "Move to " + naam);
  }

  /* Het archief toont andere kolommen dan de live lijst, dus de rij wordt daar
     opnieuw opgebouwd uit wat de kaart draagt. Wie bezorgd heeft weten we op
     dit punt niet, vandaar een streepje in plaats van een verzonnen naam. */
  function naarArchief(kaart) {
    var romp = document.querySelector('[data-view="archive"] tbody');
    if (!romp) return;
    /* Een ASAP-kaart noemt geen tijd; de bestelling heeft er wel een. */
    var tijd = kaart.dataset.when || "";
    var nieuw = document.createElement("tr");
    nieuw.setAttribute("data-filter", "today last 7 days last 30 days");
    nieuw.innerHTML =
      '<td></td>' +
      '<td><span class="when"><span class="when__day">Today</span></span></td>' +
      '<td></td>' +
      '<td><span class="badge badge--muted">&mdash;</span></td>';
    nieuw.cells[0].textContent = kaart.querySelector(".ocard__dest").textContent.trim();
    nieuw.cells[1].querySelector(".when").append(tijd);
    /* De kaart toont het bedrag niet meer; het staat er wel op. */
    nieuw.cells[2].textContent = kaart.dataset.pay || "";
    romp.insertBefore(nieuw, romp.firstChild);
  }

  /* Eén stap verder, of je nu op de regel klikt of in het venster van de
     bestelling. */
  function zetStapDoor(kaart) {
    var doel = VOLGENDE[kaart.dataset.filter];
    if (!doel) return;

    var naam = kaart.querySelector(".ocard__dest").textContent.trim();
    if (doel === "archief") {
      naarArchief(kaart);
      kaart.remove();
    } else {
      /* De kaart verhuist naar de kolom van zijn nieuwe status; in de
         lijststand is dat dezelfde beweging, alleen verticaal. */
      kaart.dataset.filter = doel;
      zetStapKnop(kaart);
      var groep = bord.querySelector('.group[data-status="' + doel + '"]');
      var lijst = groep && groep.querySelector(".group__list");
      if (lijst) { lijst.appendChild(kaart); sorteerOpTijd(groep); }
    }

    zetKolomTellers();
    showToast(doel === "archief" ? naam + " archived" : naam + " moved to " + STAPNAAM[doel]);
  }

  document.addEventListener("click", function (e) {
    var knop = e.target.closest(".ocard .rowact .btn--accent");
    if (knop) zetStapDoor(knop.closest(".ocard"));
  });

  /* ---- Wat de eigenaar moet opmerken -------------------------------------
     Twee dingen staan niet in het adres en niet in de tijd: of er contant
     betaald wordt -- dan moet er wisselgeld mee -- en of de klant iets heeft
     doorgegeven. Allebei een teken rechts op de regel, met de uitleg eronder
     zodra je het aanwijst. Ze komen uit wat de regel zelf draagt, zodat ze
     niet kunnen afwijken van wat er in het venster staat. */
  function merkteken(icoon, label, tekst) {
    var merk = document.createElement("button");
    merk.type = "button";
    merk.className = "omark";
    merk.setAttribute("aria-expanded", "false");
    merk.setAttribute("aria-label", label);
    /* Dezelfde teller-op-een-klik als bij de adressen van een klant; app.js
       §10 zet het venster neer en haalt het weer weg. */
    merk.dataset.notepop = tekst;
    merk.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#' + icoon + '"/></svg>';
    return merk;
  }

  /* Het vak staat er altijd, ook zonder teken: anders is de regel eronder een
     streep breder en begint het merkje met de tijd op elke regel ergens
     anders. */
  function zetMerktekens(kaart) {
    var oud = kaart.querySelector(".omarks");
    if (oud) oud.remove();
    var plek = document.createElement("span");
    plek.className = "omarks";
    if (kaart.dataset.note) plek.appendChild(merkteken("i-note", "Customer note", kaart.dataset.note));
    kaart.appendChild(plek);
  }

  if (bord) {
    bord.querySelectorAll(".ocard").forEach(zetStapKnop);
    bord.querySelectorAll(".ocard").forEach(zetStip);
    bord.querySelectorAll(".ocard").forEach(zetMerktekens);
    bord.querySelectorAll(".group[data-status]").forEach(sorteerOpTijd);
    zetKolomTellers();
  }

  /* ---- Een bestelling opengeslagen ---------------------------------------
     De live lijst en het archief openen hetzelfde venster. Wat erin staat
     komt van de regel waarop je klikt: een kaartje draagt zijn gegevens in
     data-attributen, een archiefrij deels in zijn cellen. */
  var orderVenster = document.getElementById("order-dialog");
  var orderStap = orderVenster && orderVenster.querySelector("#order-step");
  var orderRegel = null;   /* de regel waar het open venster bij hoort */
  var orderBron = null;    /* dezelfde regel, ook als hij uit het archief komt */
  var huidigeBestelling = null;   /* wat het open venster toont */

  function leesBestelling(rij) {
    var kaart = rij.classList.contains("ocard");
    var bestemming = kaart
      ? rij.querySelector(".ocard__dest").textContent.trim()
      : (rij.dataset.dest || rij.cells[0].textContent.trim());
    /* Afhalen heeft geen adres en geen bezorger; dat scheelt ook de
       bezorgkosten onder de regels. */
    var afhalen = kaart ? rij.dataset.type === "collection" : (bestemming === "Collection" || bestemming === "Takeaway");
    return {
      nr: rij.dataset.order || "",
      naam: rij.dataset.name || "",
      adres: afhalen ? "Pickup in store" : bestemming,
      tel: rij.dataset.phone || "",
      mail: rij.dataset.mail || "",
      geplaatst: rij.dataset.placed || "",
      /* Wat de klant wilde staat op de regel: het merkje toont wat wij denken
         te halen, en dat is iets anders. */
      wens: rij.dataset.wish || "",
      eta: rij.dataset.eta || "",
      wijze: rij.dataset.method || "",
      bezorger: rij.dataset.courier !== undefined ? rij.dataset.courier
        : (afhalen || kaart || !rij.cells[3]) ? "" : rij.cells[3].textContent.trim(),
      bedrag: rij.dataset.pay || (rij.cells && rij.cells[2] ? rij.cells[2].textContent.trim() : ""),
      afhalen: afhalen
    };
  }

  /* Van de betaalwijze doet er maar een ding toe: staat het geld er al, of
     moet het nog bij de deur komen. Groen voor wat binnen is, grijs voor wat
     je nog moet innen. */
  function isContant(wijze) { return (wijze || "").toLowerCase() === "cash"; }

  function zetBetaalMerk(wijze) {
    var merk = orderVenster.querySelector('[data-oveld="paid"]');
    if (!merk) return;
    var contant = isContant(wijze);
    merk.textContent = contant ? "Cash" : "Paid online";
    merk.className = "badge " + (contant ? "badge--muted" : "badge--active");
  }

  /* Een gegeven mag op meer dan een plek in het venster staan — het totaal
     staat bij de klant en onder de regels — dus alle plekken krijgen het. */
  function zetVeld(naam, waarde) {
    orderVenster.querySelectorAll('[data-oveld="' + naam + '"]').forEach(function (vak) {
      vak.textContent = waarde;
    });
  }

  function zetOrderRij(naam, aan) {
    var rij = orderVenster.querySelector('[data-orow="' + naam + '"]');
    if (rij) rij.hidden = !aan;
  }

  /* Wie vandaag rijdt staat op de bezorgerspagina aan. Alleen die namen komen
     in de keuzelijst; wie uit staat is er niet. Stond er al iemand op deze
     bestelling, dan blijft hij staan ook als hij inmiddels uit staat: anders
     zou hij er stilletjes af vallen. */
  function vulBezorgers(gekozen) {
    var keuze = document.getElementById("order-courier");
    if (!keuze) return;
    var namen = [];
    document.querySelectorAll('[data-view="deliverers"] tbody tr').forEach(function (rij) {
      if (rij.dataset.on === "no") return;
      namen.push(rij.cells[0].textContent.trim());
    });
    if (gekozen && namen.indexOf(gekozen) < 0) namen.unshift(gekozen);

    keuze.innerHTML = "";
    var leeg = document.createElement("option");
    leeg.value = "";
    leeg.textContent = "Not assigned";
    keuze.appendChild(leeg);
    namen.forEach(function (naam) {
      var optie = document.createElement("option");
      optie.textContent = naam;
      keuze.appendChild(optie);
    });
    keuze.value = gekozen || "";
  }

  /* Hoe ver de bestelling is. Een rij die nog op het bord staat weet het van
     zichzelf; een rij uit het archief is per definitie klaar. */
  var ORDERSTAPPEN = ["new", "kitchen", "outgoing", "archief"];

  function zetOrderStand(rij, afhalen) {
    var nu = rij.classList.contains("ocard") ? (rij.dataset.filter || "new") : "archief";
    var bij = ORDERSTAPPEN.indexOf(nu);
    if (bij < 0) bij = ORDERSTAPPEN.length - 1;

    /* De stap de keuken uit heet naar wat er dan gebeurt. */
    zetVeld("stepout", afhalen ? "Ready" : "Outgoing");

    orderVenster.querySelectorAll(".ostep__item").forEach(function (stap, i) {
      stap.classList.toggle("is-done", i < bij);
      stap.classList.toggle("is-now", i === bij);
      if (i === bij) zetVeld("stepname", stap.querySelector(".ostep__name").textContent);
    });
    /* Het gekleurde deel loopt van het eerste punt tot het punt waar hij staat;
       de punten liggen op gelijke afstand over de hele lijn. */
    var deel = bij / (ORDERSTAPPEN.length - 1);
    orderVenster.querySelector(".ostep")
      .style.setProperty("--stap", "calc((100% - 12px) * " + deel.toFixed(4) + ")");
    zetVeld("stepcount", "step " + (bij + 1) + " of " + ORDERSTAPPEN.length);
  }

  /* De lijst met wat er besteld is open- of dichtklappen. */
  function zetProductLijst(open) {
    var vak = orderVenster.querySelector(".odlg__prod");
    if (!vak) return;
    vak.classList.toggle("is-open", open);
    vak.querySelector(".odlg__prodhead").setAttribute("aria-expanded", String(open));
    vak.querySelector(".odlg__prodbody").hidden = !open;
  }

  function openBestelling(rij) {
    var b = leesBestelling(rij);
    huidigeBestelling = b;
    zetVeld("nr", (b.afhalen ? "Collection order " : "Delivery order ") + b.nr);
    /* Hoeveel regels de bestelling telt, zodat de kop het zegt ook als de
       lijst dicht staat. */
    var aantal = orderVenster.querySelectorAll(".oitem").length;
    zetVeld("count", "(" + aantal + (aantal === 1 ? " item)" : " items)"));
    zetOrderStand(rij, b.afhalen);
    zetVeld("name", b.naam);
    zetVeld("address", b.adres);
    zetVeld("phone", b.tel);
    zetVeld("mail", b.mail);
    zetVeld("placed", b.geplaatst);
    zetVeld("wish", b.wens);
    zetVeld("eta", b.eta);
    zetVeld("method", b.wijze);
    zetBetaalMerk(b.wijze);
    /* Contant is nog niet betaald, dus valt er ook niets terug te storten. */
    zetVeld("cancel", isContant(b.wijze) ? "Cancel order" : "Cancel and refund order");
    /* Wie het brengt kies je hier; bij afhalen is er niemand te kiezen. */
    vulBezorgers(b.bezorger);
    zetVeld("total", b.bedrag);
    zetOrderRij("courier", !b.afhalen);
    zetOrderRij("fee", !b.afhalen);
    /* De foto bij elke regel komt uit de menukaart: heeft het gerecht daar
       een plaatje, dan staat dat hier ook. Anders blijft het lege teken. */
    orderVenster.querySelectorAll(".oitem").forEach(function (regel) {
      var vak = regel.querySelector(".oitem__thumb");
      if (!vak) return;
      var naam = regel.querySelector(".oitem__name").firstChild.textContent.trim();
      var gerecht = [].filter.call(document.querySelectorAll('[data-view="products"] .prod'), function (p) {
        return p.querySelector(".prod__name").textContent.trim() === naam;
      })[0];
      var foto = gerecht && gerecht.querySelector(".prod__thumb img");
      var oud = vak.querySelector("img, svg");
      var nieuw;
      if (foto) { nieuw = document.createElement("img"); nieuw.alt = ""; nieuw.src = foto.src; }
      else { nieuw = document.createElementNS("http://www.w3.org/2000/svg", "svg"); nieuw.setAttribute("class", "icon"); nieuw.setAttribute("aria-hidden", "true"); nieuw.innerHTML = '<use href="#i-image"/>'; }
      vak.replaceChild(nieuw, oud);
    });
    /* Adres en contact. Een bestelling kent hier alleen de straat; postcode
       en plaats komen in het echt uit het adres van de klant. Dit voorbeeld
       neemt de plaats van de zaak en maakt een vaste postcode bij de straat,
       zodat dezelfde straat altijd dezelfde postcode heeft. */
    var zaakAdres = document.getElementById("store-address");
    var plaats = ((zaakAdres ? zaakAdres.textContent : "").match(/\d{4}\s?[A-Z]{2}\s+(.+)$/) || [])[1] || "";
    var h = (b.adres || "").split("").reduce(function (n, c) { return (n * 31 + c.charCodeAt(0)) % 9973; }, 7);
    var postcode = (3011 + h % 80) + " " + String.fromCharCode(65 + h % 26) + String.fromCharCode(65 + (h >> 3) % 26);
    zetVeld("zipcity", (postcode + " " + plaats).trim());
    zetVeld("street", b.adres);
    zetOrderRij("zipcity", !b.afhalen);
    zetOrderRij("street", !b.afhalen);

    orderBron = rij;
    /* Een archiefrij is al klaar; daar valt niets meer door te zetten. */
    orderRegel = rij.classList.contains("ocard") ? rij : null;
    if (orderStap) {
      var stap = orderRegel ? stapNaam(orderRegel) : "";
      orderStap.hidden = !stap;
      if (stap) {
        orderStap.textContent = stap;
        orderStap.setAttribute("aria-label",
          stap === "Kitchen" || stap === "Archive" ? "Move to " + stap : stap);
      }
    }

    /* Een volgende bestelling begint weer bovenaan, met de lijst open. */
    zetProductLijst(true);
    orderVenster.querySelector(".dialog__body").scrollTop = 0;
    orderVenster.hidden = false;
  }

  if (orderVenster) {
    /* Een bezorger kiezen geldt meteen: de rij onthoudt hem, zodat hij er bij
       de volgende keer openslaan nog staat. */
    var bezorgVeld = document.getElementById("order-courier");
    if (bezorgVeld) {
      bezorgVeld.addEventListener("change", function () {
        var naam = bezorgVeld.value;
        if (orderBron) orderBron.dataset.courier = naam;
        showToast(naam ? naam + " will bring this order" : "No deliverer on this order");
      });
    }

    document.addEventListener("click", function (e) {
      /* Een teken op de regel heeft zijn eigen venster; dan hoort de
         bestelling niet ook nog open te gaan. */
      var rij = e.target.closest(".ocard, .table--archive tbody tr, .table--corders tbody tr");
      if (rij && !e.target.closest(".omark")) { openBestelling(rij); return; }
      var lijstKop = e.target.closest("#order-dialog .odlg__prodhead");
      if (lijstKop) {
        zetProductLijst(!lijstKop.closest(".odlg__prod").classList.contains("is-open"));
        return;
      }
      if (e.target.closest("#order-step") && orderRegel) {
        /* Doorzetten sluit het venster: de bestelling staat daarna ergens
           anders, en wat je hier las klopt dan niet meer. */
        zetStapDoor(orderRegel);
        orderVenster.hidden = true;
        return;
      }
      if (e.target.closest("[data-print-label]")) showToast("Label sent to printer");
    });
  }

  /* ========================================================================
     EEN KLANT — alles van één klant op een eigen pagina
     De regel in de lijst draagt al wat de pagina nodig heeft; de bestellingen
     eronder worden eruit afgeleid. In productie komt die lijst van de server;
     hier verdeelt hij het totaal over de laatste bestellingen, zodat de som
     klopt met wat de klant heeft uitgegeven.
     ======================================================================== */
  (function () {
    var vak = document.querySelector('[data-view="customer"]');
    if (!vak) return;
    var romp = vak.querySelector("tbody");
    var BEZORGERS = ["Youssef Amrani", "Nina Bakker", "Ruben de Wit"];
    var MAAND = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    var VANDAAG = PROTO_VANDAAG;

    /* Duizendtal met een punt, centen met een komma, zoals de rest van de
       lijsten het toont. */
    function geld(n) {
      var vast = n.toFixed(2);
      var heel = vast.slice(0, -3);
      var cent = vast.slice(-2);
      if (heel.length > 3) heel = heel.slice(0, heel.length - 3) + "." + heel.slice(heel.length - 3);
      return "€ " + heel + "," + cent;
    }
    function datum(d) { return d.getDate() + " " + MAAND[d.getMonth()] + " " + d.getFullYear(); }

    function zet(naam, waarde) {
      var el = vak.querySelector('[data-cveld="' + naam + '"]');
      if (el) el.textContent = waarde;
    }

    /* De laatste bestellingen, hoogstens vijf. Passen ze er allemaal in, dan
       tellen ze samen op tot het totaal; anders zijn het de recentste. */
    function bestellingen(aantal, totaal, dagen, adressen) {
      var toon = Math.min(aantal, 5);
      var rijen = [];
      var allemaal = toon === aantal;
      var per = allemaal ? totaal / toon : totaal / aantal;
      var rest = allemaal ? totaal - Math.round(per * 100) / 100 * toon : 0;
      for (var i = 0; i < toon; i++) {
        var d = new Date(VANDAAG.getTime());
        d.setDate(d.getDate() - dagen - i * 9);
        var bedrag = Math.round(per * 100) / 100 + (i === 0 ? Math.round(rest * 100) / 100 : 0);
        var afhalen = i % 3 === 2;
        rijen.push({
          /* Waarop gesorteerd wordt staat op de regel: hoeveel dagen geleden,
             en het bedrag als getal. */
          dagen: dagen + i * 9,
          datum: datum(d),
          /* Het bestelnummer zoals op het bord: jaar, maand en dag, en een
             volgnummer van die dag. */
          nr: String(d.getFullYear()).slice(2) + ("0" + (d.getMonth() + 1)).slice(-2) + ("0" + d.getDate()).slice(-2) + "A0" + (i + 1),
          wijze: ["iDEAL", "Visa", "Cash", "iDEAL", "Mastercard"][i],
          tijd: ["18:40", "17:05", "19:20", "12:35", "20:10"][i],
          wat: afhalen ? "Takeaway" : adressen[i % adressen.length],
          afhalen: afhalen,
          bedrag: bedrag,
          bezorger: afhalen ? "" : BEZORGERS[i % BEZORGERS.length]
        });
      }
      return rijen;
    }

    function vul(rij) {
      var naam = rij.cells[1].textContent.trim();
      var adresCel = rij.cells[2];
      var alle = adresCel.querySelector("[data-codes]");
      var adressen = alle
        ? alle.dataset.codes.split(",").map(function (s) { return s.trim(); })
        : [adresCel.textContent.trim()];
      var aantal = Number(rij.dataset.orders) || 0;
      var besteed = Number(rij.dataset.spent) || 0;

      zet("name", naam);
      zet("mail", rij.dataset.mail || "");
      /* Contact: naam, nummer en e-mail voor het venster. Er staat nog geen
         nummer bij de klanten; dit voorbeeld maakt er een uit het e-mailadres,
         zodat dezelfde klant altijd hetzelfde nummer heeft. */
      var mail = rij.dataset.mail || "";
      var cijfers = String(mail.split("").reduce(function (n, c) { return (n * 31 + c.charCodeAt(0)) % 100000000; }, 7));
      while (cijfers.length < 8) cijfers = "0" + cijfers;
      var tel = rij.dataset.phone || "+31 6 " + cijfers.slice(0, 4) + " " + cijfers.slice(4);
      document.getElementById("contact-title").textContent = "Contact " + naam;
      var telVeld = document.getElementById("contact-phone");
      telVeld.textContent = tel;
      telVeld.href = "tel:" + tel.replace(/\s/g, "");
      var mailVeld = document.getElementById("contact-mail");
      mailVeld.textContent = mail;
      mailVeld.href = "mailto:" + mail;
      zet("spend", geld(besteed));
      zet("orders", aantal + (aantal === 1 ? " order" : " orders"));
      zet("avg", aantal ? geld(besteed / aantal) : "—");
      zet("count", aantal + (aantal === 1 ? " order" : " orders"));

      romp.textContent = "";
      bestellingen(aantal, besteed, Number(rij.dataset.lastdays) || 0, adressen).forEach(function (b) {
        var tr = document.createElement("tr");
        tr.dataset.ago = b.dagen;
        tr.dataset.amount = b.bedrag.toFixed(2);
        tr.innerHTML =
          "<td></td><td></td>" +
          "<td></td>" +
          "<td></td>" +
          '<td><span class="badge badge--muted"></span></td>';
        tr.cells[0].textContent = b.datum;
        tr.cells[1].textContent = b.tijd;
        tr.cells[2].textContent = b.wat;
        tr.cells[3].textContent = geld(b.bedrag);
        tr.cells[4].querySelector(".badge").textContent = b.bezorger || "N.A.";
        /* Wat het bestelvenster nodig heeft; dezelfde gegevens als een regel
           in het archief, want ook deze bestellingen zijn klaar. */
        tr.dataset.order = b.nr;
        tr.dataset.name = naam;
        tr.dataset.mail = mail;
        tr.dataset.phone = tel;
        tr.dataset.placed = b.tijd;
        tr.dataset.wish = b.tijd;
        tr.dataset.eta = b.tijd;
        tr.dataset.method = b.wijze;
        tr.dataset.pay = geld(b.bedrag);
        tr.dataset.dest = b.wat;
        tr.dataset.courier = b.bezorger;
        romp.appendChild(tr);
      });
      /* Een andere klant begint weer bij All, zonder zoekwoord of filter. */
      var kop = vak.querySelector(".panel__head");
      var stop = kop.querySelector(".psearch__cancel");
      if (kop.classList.contains("is-searching") && stop) stop.click();
      var alles = kop.querySelector(".tabs .tab");
      if (alles) alles.click();
    }

    document.getElementById("cust-contact").addEventListener("click", function () {
      document.getElementById("contact-dialog").hidden = false;
    });

    /* Kopieren zegt even "Copied" op de knop zelf, en daarna weer Copy. */
    document.getElementById("contact-dialog").addEventListener("click", function (e) {
      var knop = e.target.closest("[data-copy]");
      if (!knop) return;
      naarKlembord(document.getElementById(knop.dataset.copy).textContent);
      var woord = knop.querySelector("span");
      woord.textContent = "Copied";
      clearTimeout(knop.terug);
      knop.terug = setTimeout(function () { woord.textContent = "Copy"; }, 1500);
      showToast(knop.dataset.copyName + " copied");
    });

    /* Alleen de naam opent de klant. De rest van de regel doet niets: op een
       telefoon raak je anders de hele regel aan terwijl je wilde aankruisen,
       schuiven of een adres bekijken. */
    document.addEventListener("click", function (e) {
      var naam = e.target.closest('[data-view="customers"] [data-cust-open]');
      if (!naam) return;
      var rij = naam.closest("tr");
      vul(rij);
      openPageSub("customer", rij.cells[1].textContent.trim());
    });

    /* Vanuit een bestelling: More actions > Go to customer profile. */
    document.addEventListener("klant-openen", function (e) {
      vul(e.detail);
      openPageSub("customer", e.detail.cells[1].textContent.trim());
    });
  })();

  /* ---- Acties achter de drie puntjes in het bestelvenster -------------
     Naar de klant (ook via de naam bovenaan): zijn profiel uit de
     klantenlijst, of, als hij daar niet staat, een profiel opgebouwd uit wat
     de bestelling weet. Annuleren en terugbetalen vraagt eerst of het zeker
     is; een lopende bestelling gaat daarna van het bord. */
  if (orderVenster) {
    document.addEventListener("click", function (e) {
      if (e.target.closest("[data-order-klant]") && huidigeBestelling) {
        var b = huidigeBestelling;
        orderVenster.hidden = true;
        var klanten = [].slice.call(document.querySelectorAll('[data-view="customers"] tbody tr'));
        var rij = klanten.filter(function (r) {
          return r.cells[1] && r.cells[1].textContent.trim() === b.naam;
        })[0];
        if (!rij) {
          rij = document.createElement("tr");
          rij.innerHTML = "<td></td><td></td><td></td>";
          rij.cells[1].textContent = b.naam;
          rij.cells[2].textContent = b.afhalen ? "" : b.adres;
          rij.dataset.mail = b.mail;
          rij.dataset.phone = b.tel;
          rij.dataset.orders = "1";
          rij.dataset.spent = String(parseFloat((b.bedrag || "0").replace(/[^\d.,]/g, "").replace(",", ".")) || 0);
          rij.dataset.lastdays = "0";
        }
        var nav = document.querySelector('.nav__item[data-page="customers"]');
        if (nav) nav.click();
        document.dispatchEvent(new CustomEvent("klant-openen", { detail: rij }));
        return;
      }

      if (e.target.closest("[data-order-cancel]") && huidigeBestelling) {
        var best = huidigeBestelling;
        var regel = orderRegel;
        orderVenster.hidden = true;
        /* Bij contant is er nog geen geld binnen: dan gaat de bestelling
           alleen van het bord en valt er niets terug te storten. */
        var contant = isContant(best.wijze);
        vraag({
          titel: contant ? "Cancel order?" : "Cancel and refund order?",
          tekst: "Order " + best.nr + " for " + best.naam + " will be cancelled" +
            (contant ? ". Nothing has been paid yet, so there is nothing to refund."
                     : " and " + best.bedrag + " refunded to the customer.") +
            " This can’t be undone.",
          knop: contant ? "Cancel order" : "Cancel and refund",
          actie: function () {
            if (regel) { regel.remove(); zetKolomTellers(); }
            showToast("Order " + best.nr + (contant ? " cancelled" : " cancelled and refunded"));
          }
        });
      }
    });
  }

  /* ---- Paginakop: actieknop en paginagebonden bediening ------------------ */
  var pageAction = document.getElementById("page-action");
  var pageActionLabel = document.getElementById("page-action-label");

  var pageActionIcon = document.getElementById("page-action-icon");

  /* Elke lijstpagina heeft zijn eigen actie; Online Store wijkt af met een
     zachte knop in plaats van de primaire toevoegknop. */
  var PAGINA_ACTIES = {
    /* Menupaginas: alleen tekst op de knop. */
    products:       { label: "Add product",   zacht: false },
    choices:        { label: "Add group",     zacht: false },
    categories:     { label: "Add category", zacht: false },
    discounts:      { label: "Create discount", zacht: false, venster: "disctype-dialog" },
    "email-campaigns": { label: "New campaign", zacht: false, opent: "campaign-new" },
    "online-store": { label: "View store",    zacht: false }
  };

  /* Sommige pagina's hebben meer nodig dan één knop (Orders: een filter plus
     een hoofdactie). Die blokken staan in de page-head en dragen data-tools. */
  var pageTools = document.querySelectorAll("[data-tools]");

  function syncPageTools(page) {
    var eigen = false;
    pageTools.forEach(function (el) {
      var match = el.dataset.tools === page;
      el.hidden = !match;
      if (match) eigen = true;
    });
    return eigen;
  }

  function syncPageAction(page) {
    /* Een eigen bedieningsblok vervangt de generieke actieknop. */
    if (syncPageTools(page)) { pageAction.hidden = true; return; }

    var actie = PAGINA_ACTIES[page];
    pageAction.hidden = !actie;
    if (!actie) return;
    pageActionLabel.textContent = actie.label;
    /* Zonder icoon verdwijnt het teken; .hidden werkt niet op een svg, dus
       het attribuut zelf. */
    var teken = pageActionIcon.parentNode;
    if (actie.icon) { pageActionIcon.setAttribute("href", "#" + actie.icon); teken.removeAttribute("hidden"); }
    else teken.setAttribute("hidden", "");
    /* Acties die een aanmaakscherm openen dragen dat scherm mee; de
       gedelegeerde handler in §2 pikt data-open-view op. */
    if (actie.opent) {
      pageAction.dataset.openView = actie.opent;
      pageAction.dataset.viewTitle = actie.label;
    } else {
      delete pageAction.dataset.openView;
      delete pageAction.dataset.viewTitle;
    }
    /* Een actie die eerst een vraag stelt opent een venster; de keuze daarin
       opent het scherm. */
    if (actie.venster) pageAction.dataset.dialog = actie.venster;
    else delete pageAction.dataset.dialog;
    pageAction.classList.toggle("btn--soft", actie.zacht);
    pageAction.classList.toggle("btn--primary", !actie.zacht);
    /* Niets om aan toe te voegen zolang de pagina niet af is. */
    if (WIP[page]) pageAction.hidden = true;
  }

  /* ---- De deur open of dicht ---------------------------------------------
     Drie standen, en maar een ervan kies je zelf. Buiten de openingstijden is
     de winkel dicht: dan valt er niets aan te zetten en wacht de schakelaar
     tot je weer opengaat. Binnen die tijden bepaalt de schakelaar of er
     bestellingen binnenkomen of dat het even pauze is, bijvoorbeeld als de
     keuken moet bijkomen. */
  var winkelSchakelaar = document.getElementById("store-switch");

  if (winkelSchakelaar) {
    var winkelKaart = document.getElementById("store-open");
    var winkelStand = winkelKaart.querySelector("[data-store-state]");
    var DAGEN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

    /* De openingstijden van vandaag staan op de instellingenpagina. Elke dag
       kan meer dan een blok hebben; het is open zolang de klok in een ervan
       valt. Staat de dag uit, dan is er niets open. */
    function binnenOpeningstijd() {
      var nu = new Date();
      var dag = DAGEN[nu.getDay()];
      var rij = null;
      document.querySelectorAll('[data-hours="delivery"] .hrow').forEach(function (r) {
        var kop = r.querySelector(".rev__title");
        if (kop && kop.textContent.trim() === dag) rij = r;
      });
      /* Zonder tijden op de pagina gaan we ervan uit dat er open is; een
         prototype hoort niet dicht te zitten omdat er iets ontbreekt. */
      if (!rij || rij.classList.contains("is-off")) return !rij;

      var minuten = nu.getHours() * 60 + nu.getMinutes();
      var open = false;
      rij.querySelectorAll(".shift").forEach(function (blokje) {
        var velden = blokje.querySelectorAll(".time");
        if (velden.length !== 2) return;
        var van = inMinuten(velden[0].value);
        var tot = inMinuten(velden[1].value);
        if (van === null || tot === null) return;
        /* Een blok dat over middernacht loopt eindigt de volgende dag. */
        if (tot <= van) tot += 24 * 60;
        if (minuten >= van && minuten < tot) open = true;
      });
      return open;
    }

    function zetWinkel(melden) {
      var open = binnenOpeningstijd();
      winkelKaart.classList.toggle("is-gesloten", !open);
      winkelSchakelaar.disabled = !open;
      var pauze = open && !winkelSchakelaar.checked;
      winkelKaart.classList.toggle("is-pauze", pauze);
      winkelStand.textContent = !open ? "Closed" : (pauze ? "Orders paused" : "Open for orders");
      if (melden) {
        showToast(winkelSchakelaar.checked
          ? "Your store takes orders again"
          : "Orders paused. Guests see your store but cannot order");
      }
    }

    winkelSchakelaar.addEventListener("change", function () { zetWinkel(true); });
    zetWinkel(false);
    /* De klok loopt door; zonder dit zou de winkel pas bij de volgende
       paginawissel dichtgaan. */
    setInterval(function () { zetWinkel(false); }, 30000);
  }

  /* ---- Een bezorger erbij, of een bestaande aanpassen --------------------
     De knop rechtsboven opent een leeg venster met twee velden; een rij in
     de lijst opent datzelfde venster met zijn naam en nummer erin. Een
     nummer verandert nu eenmaal vaker dan dat er iemand bij komt, en een
     tweede venster voor dezelfde twee velden zou niets toevoegen. */
  var riderVenster = document.getElementById("rider-dialog");

  if (riderVenster) {
    var riderTel = document.getElementById("rider-phone");
    var riderMail = document.getElementById("rider-mail");
    var riderTitel = document.getElementById("rider-title");
    /* De rij die openstaat. Aanmaken kan hier niet: een bezorger meldt
       zich zelf aan met de code. */
    var riderRij = null;

    /* De stand staat op de rij; het merkje in de laatste cel laat hem zien. */
    function zetRijStand(rij, aan) {
      rij.dataset.on = aan ? "yes" : "no";
      var merk = rij.cells[rij.cells.length - 1].querySelector(".badge");
      merk.className = "badge " + (aan ? "badge--active" : "badge--muted");
      merk.textContent = aan ? "Active" : "Offline";
    }

    /* ---- Zijn bestellingen in het archief -------------------------------
       In plaats van zelf een lijst in het venster te bouwen sturen we je
       naar het archief met het filter al aangezet: daar staat alles al,
       met zoeken, sorteren en de bestelling zelf erachter. */
    function naarArchief(naam) {
      riderVenster.hidden = true;
      var nav = document.querySelector('.nav__item[data-page="archive"]');
      if (nav) nav.click();
      var kop = document.querySelector('[data-view="archive"] .panel__head');
      if (!kop) return;
      var psearch = kop.querySelector(".psearch");
      kop.classList.add("is-searching");
      /* Een vorige keuze zou ernaast blijven staan en samen filteren. */
      psearch.querySelectorAll(".fchip").forEach(function (chip) { chip.remove(); });

      var filter = leesFilters(psearch).filter(function (f) { return f.naam === "Deliverer"; })[0];
      if (filter) {
        var chip = chipVanFilter(filter);
        psearch.querySelector(".fadd").before(chip);
        chip.querySelectorAll(".fopt input").forEach(function (keuze) {
          if (keuze.nextElementSibling.textContent.trim() === naam) keuze.checked = true;
        });
        syncChip(chip);
      }
      vulFilterMenu(psearch);
      syncClearAll(psearch);
      pasPaneelFilter(kop);
    }

    document.getElementById("rider-view").addEventListener("click", function () {
      if (riderRij) naarArchief(riderRij.cells[0].textContent.trim());
    });

    /* ---- Hoe lang geleden hij iets deed --------------------------------
       Dit is de kolom die de volgorde bepaalt, en niet toevallig: iemand
       die aan staat maar al twee uur stilstaat is vrijwel altijd iemand
       die vergeten is uit te loggen. Daarom staat die hier bovenaan en
       springt zijn tijd eruit. */
    var RIDER_STIL = 60;

    function riderGeleden(min) {
      min = Number(min) || 0;
      if (min < 1) return "just now";
      if (min < 60) return min + " min ago";
      var uren = Math.round(min / 60);
      if (uren < 24) return uren + (uren === 1 ? " hour ago" : " hours ago");
      var dagen = Math.round(uren / 24);
      return dagen + (dagen === 1 ? " day ago" : " days ago");
    }

    function riderTeken(rij) {
      var aan = rij.dataset.on !== "no";
      var min = Number(rij.dataset.seen) || 0;
      var cel = rij.querySelector(".seen");
      cel.textContent = riderGeleden(min);
      cel.classList.toggle("seen--stil", aan && min >= RIDER_STIL);
      /* Wie uit staat valt niets meer uit te zetten. */
      rij.querySelector(".duty__meer").hidden = !aan;
    }

    function riderStand(rij) {
      var aan = rij.dataset.on !== "no";
      var geleden = riderGeleden(rij.dataset.seen);
      document.getElementById("rider-off").hidden = !aan;
      document.getElementById("rider-app").textContent = !aan
        ? "Not riding for you right now. Last activity " + geleden + "."
        : (rij.dataset.since
            ? "On duty for your store since " + rij.dataset.since + ". "
            : "On duty for your store. ") + "Last activity " + geleden + ".";
    }

    /* Uit zetten doet de eigenaar; aan zetten kan alleen de bezorger zelf,
       in de app. Daarom staat er een knop en geen keuzelijst: de ene kant
       op aanbieden zou een stand beloven die hier niet te maken is. */
    function riderUit(rij) {
      zetRijStand(rij, false);
      delete rij.dataset.since;
      riderTeken(rij);
      showToast(rij.cells[0].textContent.trim() + " is off duty");
    }

    /* De laatste activiteit bepaalt de volgorde, nieuwste bovenaan. */
    var riderLijst = document.querySelector('[data-view="deliverers"] tbody');
    Array.prototype.slice.call(riderLijst.rows)
      .sort(function (a, b) { return (Number(a.dataset.seen) || 0) - (Number(b.dataset.seen) || 0); })
      .forEach(function (rij) { riderLijst.appendChild(rij); riderTeken(rij); });

    function riderOpen(rij) {
      riderRij = rij;
      riderTel.textContent = rij.cells[1].textContent.trim();
      riderMail.textContent = rij.dataset.mail || "";
      /* Zijn eigen naam boven zijn eigen gegevens; wie er nog niet is heeft
         er nog geen, dus dan staat er wat je aan het doen bent. */
      riderTitel.textContent = rij.cells[0].textContent.trim();
      riderStand(rij);
      riderVenster.hidden = false;
    }

    /* Hem hier weghalen maakt zijn account niet kapot: hij rijdt bij de
       buren gewoon door. Het is de koppeling met deze zaak die weggaat. */
    document.getElementById("rider-weg").addEventListener("click", function () {
      if (!riderRij) return;
      var rij = riderRij, naam = rij.cells[0].textContent.trim();
      vraag({
        titel: "Remove " + naam + " from your store?",
        tekst: "You can no longer assign deliveries to " + naam + ", and the hours ridden for you stay in the archive. Their Opining account and their work for other kitchens are untouched; they can link up again by scanning your code.",
        knop: "Remove",
        actie: function () {
          rij.remove();
          riderVenster.hidden = true;
          showToast(naam + " removed");
        }
      });
    });

    /* Er valt hier niemand aan te maken, alleen binnen te laten. */
    document.getElementById("rider-add").addEventListener("click", function () {
      document.getElementById("rider-code-dialog").hidden = false;
    });
    /* Een rij opent zichzelf. */
    document.getElementById("rider-off").addEventListener("click", function () {
      if (!riderRij) return;
      riderUit(riderRij);
      riderStand(riderRij);
    });

    document.addEventListener("click", function (e) {
      var rij = e.target.closest('[data-view="deliverers"] tbody tr');
      if (!rij) return;
      if (e.target.closest("[data-rider-off]")) { riderUit(rij); return; }
      /* De puntjes horen bij de regel maar openen hem niet. */
      if (e.target.closest(".sort")) return;
      riderOpen(rij);
    });


    /* Ritten en opgehaald geld gaan over een periode; elke cel draagt de vier
       standen bij zich, gescheiden door een streep. */
    var riderRange = document.getElementById("rider-range");
    var riderPeriodeKnop = riderRange.querySelector(".dpick__btn");
    var riderPaneel = riderRange.querySelector(".dpick__panel");
    var riderLabel = riderRange.querySelector(".dpick__label");
    var riderPeriodeNr = 0;

    function zetPeriode() {
      var i = riderPeriodeNr;
      document.querySelectorAll('[data-view="deliverers"] [data-rides],' +
        ' [data-view="deliverers"] [data-cash], [data-view="deliverers"] [data-hours]')
        .forEach(function (cel) {
          var standen = (cel.dataset.rides || cel.dataset.cash || cel.dataset.hours).split("|");
          cel.textContent = standen[i] !== undefined ? standen[i] : standen[0];
        });
    }

    function riderPaneelOpen(open) {
      riderRange.classList.toggle("is-open", open);
      riderPaneel.hidden = !open;
      riderPeriodeKnop.setAttribute("aria-expanded", String(open));
    }

    riderPeriodeKnop.addEventListener("click", function () {
      riderPaneelOpen(riderPaneel.hidden);
    });

    riderRange.addEventListener("click", function (e) {
      var keuze = e.target.closest("[data-period]");
      if (!keuze) return;
      riderPeriodeNr = Number(keuze.dataset.period) || 0;
      riderRange.querySelectorAll(".dpick__preset").forEach(function (p) {
        p.classList.toggle("is-active", p === keuze);
      });
      riderLabel.textContent = keuze.textContent;
      zetPeriode();
      riderPaneelOpen(false);
    });

    /* Ergens anders klikken of Escape sluit het paneel. Het donkere vlak
       hoort daarbij, en dat is een ::before van de kiezer zelf: een klik
       erop landt dus op .dpick. Daarom kijken we naar het paneel en de knop
       en niet naar de kiezer als geheel -- anders sluit hij nooit. */
    document.addEventListener("click", function (e) {
      if (riderPaneel.hidden) return;
      if (riderPaneel.contains(e.target) || riderPeriodeKnop.contains(e.target)) return;
      riderPaneelOpen(false);
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !riderPaneel.hidden) riderPaneelOpen(false);
    });

    zetPeriode();
    
  }

  /* Groepen waarvan de ouder alleen open- en dichtklapt: er bestaat geen
     Menu- of Marketing-pagina, alleen subpagina's. Orders staat hier bewust
     niet tussen — die ouder is zelf een pagina en regelt zich in showPage. */
  var toggleGroups = [].slice.call(document.querySelectorAll(".nav__group[data-toggle]"));

  /* De ouder houdt zijn markering zolang je op een van zijn subpagina's staat.
     Aparte klasse, want activate() wist juist alle is-active in de sidebar. */
  function syncSection() {
    toggleGroups.forEach(function (groep) {
      groep.querySelector(".nav__parent")
           .classList.toggle("is-section", !!groep.querySelector(".nav__sub-item.is-active"));
    });
  }

  function setGroup(groep, open) {
    groep.classList.toggle("is-open", open);
    groep.querySelector(".nav__parent").setAttribute("aria-expanded", String(open));
  }

  /* Orders hoort open te staan zolang je daar bent. Klap je ergens anders een
     groep open, dan laat hij los — net als de andere groepen doen zodra je
     buiten hun eigen pagina's komt. showPage regelt dat bij een paginawissel;
     de ouders hieronder navigeren niet, dus die zeggen het zelf. */
  function sluitOrders() {
    if (!ordersGroup) return;
    if (!ordersGroup.querySelector(".nav__item.is-active")) {
      ordersGroup.classList.remove("is-open");
    }
  }

  toggleGroups.forEach(function (groep) {
    groep.querySelector(".nav__parent").addEventListener("click", function () {
      setGroup(groep, !groep.classList.contains("is-open"));
      sluitOrders();
    });
  });

  /* De regel Orders in de zijbalk: op een breed scherm een gewone link, op een
     telefoon de kop van zijn groep. */
  var ordersKop = ordersGroup && ordersGroup.querySelector(".nav__item[data-page]");

  sidebar.addEventListener("click", function (e) {
    var item = e.target.closest(".nav__item[data-page]");
    if (!item) return;
    e.preventDefault();

    /* Op een telefoon neemt de drawer het hele scherm, en na een keuze gaat
       hij dicht. Zou Orders meteen navigeren, dan moest je hem opnieuw openen
       om bij Archive te komen. Hij klapt daar dus alleen open; de subregel
       Orders brengt je naar de pagina. */
    if (mqMobile.matches && item === ordersKop) {
      ordersGroup.classList.toggle("is-open");
      return;
    }

    gaNaarPagina(item);
  });

  /* Wat navigeren inhoudt, los van de klik erop: ook een knop in de pagina
     stuurt je naar een pagina, en dat moet overal hetzelfde lopen. */
  function gaNaarPagina(item) {
    /* Hetzelfde als binnen de settings: met iets onbewaards blijf je staan
       waar je bent en wijst de balk zichzelf aan. */
    if (savebarTrilt()) return;
    activate(item, sidebar);
    lastPageItem = item;
    showPage(item.dataset.page, item.dataset.title, item.dataset.icon);
    /* Ga je naar een pagina buiten een groep, dan klapt die weer dicht en
       laat de markering los. */
    toggleGroups.forEach(function (groep) {
      if (!groep.contains(item)) setGroup(groep, false);
    });
    syncSection();
    /* Vanuit de drawer bovenop de overlay: die moet weg, anders kies je een
       pagina die je niet te zien krijgt. */
    if (root.dataset.settings === "open") closeSettings();
    if (mqMobile.matches) setDrawer(false);
  }

  /* ========================================================================
     3. SETTINGS-OVERLAY
     Desktop: nav-kolom en inhoud staan naast elkaar.
     Mobiel: eerst de lijst, na een keuze de pagina met terug-knop.
     ======================================================================== */
  /* Op mobiel is de lijst een eigen scherm: zolang je niets hebt gekozen
     hoort er niets gemarkeerd te staan. Op desktop staat de inhoud er altijd
     naast, dus daar moet juist altijd één item actief zijn. */
  function clearSetActive() {
    setNav.querySelectorAll(".nav__item").forEach(function (el) {
      el.classList.remove("is-active");
      el.removeAttribute("aria-current");
    });
  }

  function ensureSetActive() {
    if (setNav.querySelector(".nav__item.is-active")) return;
    var first = setNav.querySelector(".nav__item");
    activate(first, setNav);
    showSetPage(first.dataset.set, first.dataset.title, first.dataset.icon);
  }

  function openSettings() {
    /* Staat hij al open, dan kom je hier via de drawer: die klap je dicht en
       je houdt de settingspagina waar je was. */
    if (root.dataset.settings === "open") { setDrawer(false); return; }

    closeSearch();
    lastFocus = document.activeElement;
    root.dataset.settings = "open";
    /* Settings neemt de markering in de sidebar over van de pagina. */
    lastPageItem = sidebar.querySelector(".nav__list .nav__item.is-active") || lastPageItem;
    activate(btnSettings, sidebar);
    root.dataset.settingsView = "list";
    if (mqMobile.matches) clearSetActive(); else ensureSetActive();
    /* Heropenen terwijl hij nog dichtglijdt: de sluit-animatie moet weg,
       anders blijft die de openings-animatie overrulen. */
    stopCloseAnim();
    overlay.hidden = false;
    document.body.style.overflow = "hidden";
    setDrawer(false);

    /* De dialoog zelf krijgt de focus, niet een knop of lijstitem erin: dat
       verplaatst de focus wel netjes naar de overlay, maar zonder een ring om
       iets waar de gebruiker niet naartoe is genavigeerd. */
    overlay.focus({ preventScroll: true });
  }

  /* Verbergen mag pas als de overlay is uitgegleden. De savebar zit erbinnen
     en animeert ook, dus alleen op de overlay zelf luisteren. */
  var closeTimer = null;

  function stopCloseAnim() {
    if (closeTimer) { clearTimeout(closeTimer); closeTimer = null; }
    overlay.removeEventListener("animationend", onCloseEnd);
    delete overlay.dataset.closing;
  }

  function onCloseEnd(e) {
    if (e.target !== overlay) return;
    finishClose();
  }

  function finishClose() {
    stopCloseAnim();
    overlay.hidden = true;
  }

  function closeSettings() {
    if (overlay.hidden || "closing" in overlay.dataset) return;
    if (savebarTrilt()) return;

    root.dataset.settings = "closed";
    /* Markering terug naar de pagina die eronder ligt. Klik je vanuit de
       drawer een ándere pagina aan, dan heeft die handler lastPageItem al
       bijgewerkt en zetten we dus die. */
    if (lastPageItem) activate(lastPageItem, sidebar);
    overlay.dataset.closing = "";
    overlay.addEventListener("animationend", onCloseEnd);
    /* Op een achtergrondtab bevriest de animatie en komt animationend nooit.
       Zonder vangnet blijft de overlay dan voorgoed openstaan. */
    closeTimer = setTimeout(finishClose, 400);

    document.body.style.overflow = "";
    hideSavebar();
    if (lastFocus) lastFocus.focus({ preventScroll: true });
  }

  var setTools = document.querySelectorAll("[data-set-tools], [data-sub-tools]");
  var setBadge = document.getElementById("set-badge");

  function showSetPage(page, title, icon) {
    setTitle.textContent = title;
    swapIcon(setIcon, icon);
    toonSetTools(page);

    var found = false;
    setViews.forEach(function (v) {
      var match = v.dataset.setView === page;
      v.hidden = !match;
      if (match) found = true;
    });
    if (!found) {
      var generic = document.querySelector('[data-set-view="generic"]');
      generic.hidden = false;
      document.getElementById("set-empty-title").textContent = title;
      swapIcon(document.getElementById("set-empty-icon"), icon);
    }
    overlay.scrollTop = 0;
  }

  /* ---- De betaalpagina heeft twee gezichten -------------------------------
     Voor het versturen van de aanvraag staat er reclame; zodra die verstuurd
     is, staat er wat je vanaf dan te regelen hebt. data-pay-state zegt van elk
     blok bij welke van de twee het hoort. */
  var betaalStand = "on";

  function zetBetaalStand(stand) {
    betaalStand = stand;
    document.querySelectorAll("[data-pay-state]").forEach(function (el) {
      el.hidden = el.dataset.payState !== stand;
    });
    /* De knoppen op de titelregel horen daarnaast bij één pagina; laat de
       regel hieronder daar opnieuw over beslissen. */
    var actief = setNav.querySelector(".nav__item.is-active");
    if (actief) toonSetTools(actief.dataset.set);
  }

  function toonSetTools(page) {
    setTools.forEach(function (el) {
      el.hidden = el.dataset.setTools !== page ||
        (el.dataset.payState !== undefined && el.dataset.payState !== betaalStand);
    });
  }

  /* Stand van de verificatie bij Pay.nl, op de betaalpagina als data-verify:
     setup (het account wordt aangemaakt), pending (Pay.nl controleert), done
     (akkoord) of failed. Wie de aanvraag doorloopt ziet die eerste drie na
     elkaar; echt komen die overgangen uit de koppeling met Pay.nl. */
  var betaalSectie = document.querySelector("[data-set-view=\"payments\"]");
  var verificatieTimer = null;

  function zetVerificatie(stand) {
    if (betaalSectie) betaalSectie.dataset.verify = stand;
  }

  function startVerificatie() {
    zetVerificatie("setup");
    clearTimeout(verificatieTimer);
    verificatieTimer = setTimeout(function () {
      zetVerificatie("pending");
      verificatieTimer = setTimeout(function () { zetVerificatie("done"); }, 6000);
    }, 4000);
  }
  btnSettings.addEventListener("click", openSettings);
  btnSetClose.addEventListener("click", closeSettings);

  /* Terug-knop bestaat alleen op mobiel. Sta je in een subpagina, dan gaat die
     eerst een niveau omhoog voordat hij naar de lijst terugkeert. */
  btnSetBack.addEventListener("click", function () {
    /* Terug zonder te bewaren gooit de wijziging weg; eerst de balk. */
    if (savebarTrilt()) return;
    if (backFromSub()) return;
    root.dataset.settingsView = "list";
    clearSetActive();
    hideSavebar();
    overlay.scrollTop = 0;
  });

  setNav.addEventListener("click", function (e) {
    var item = e.target.closest(".nav__item[data-set]");
    if (!item) return;
    e.preventDefault();
    /* Van pagina wisselen zou de wijziging weggooien; eerst bewaren of
       weggooien, dan pas verder. */
    if (savebarTrilt()) return;
    activate(item, setNav);
    closeSetSub();
    showSetPage(item.dataset.set, item.dataset.title, item.dataset.icon);
    root.dataset.settingsView = "page";
    hideSavebar();
  });

  /* ---- Subpagina binnen een settings-pagina ------------------------------
     Een rij met data-sub opent een niveau dieper. De kop wordt dan een
     kruimelpad: het pagina-icoon dimt, krijgt een chevron en fungeert als
     terugknop. */
  var setCrumb     = document.getElementById("set-crumb");
  var setCrumbIcon = document.getElementById("set-crumb-icon");
  var setCrumbName = document.getElementById("set-crumb-name");
  var setCrumbRoot = document.getElementById("set-crumb-root");
  var setLead      = document.getElementById("set-lead");
  var setSubs      = document.querySelectorAll("[data-set-sub]");
  var stapel       = [];   /* pagina's waar we vandaan komen, onderste eerst */

  function huidigeSub() {
    var open = document.querySelector("[data-set-sub]:not([hidden])");
    return open ? open.dataset.setSub : null;
  }

  /* Het icoon gaat een stap terug, naar de pagina direct erboven: op de
     tarievenpagina dus Payment methods, niet Payments. Daarom onthouden we
     elke stap. Het icoon is de settingspagina zelf; staat daar nog een
     subpagina tussen, dan komt op een breed scherm ook haar naam erbij. Op een
     telefoon alleen het icoon, want daar is de regel te smal. */
  function toonKruimel() {
    var boven = stapel[stapel.length - 1];
    if (!boven) { setCrumb.hidden = true; setIcon.removeAttribute("hidden"); return; }
    setCrumbIcon.querySelector("use")
      .setAttribute("href", setIcon.querySelector("use").getAttribute("href"));
    /* Alleen een echte subpagina krijgt haar naam erbij; de settingspagina
       zelf staat er al als icoon. */
    setCrumbName.textContent = boven.sub ? boven.titel : "";
    setCrumb.classList.toggle("crumb--named", !!boven.sub);
    setCrumbName.setAttribute("aria-label", "Back to " + boven.titel);
    setCrumbName.setAttribute("title", "Back to " + boven.titel);
    /* Het icoon gaat altijd naar de settingspagina zelf; die staat onderop de
       stapel. */
    setCrumbRoot.setAttribute("aria-label", "Back to " + stapel[0].titel);
    setCrumbRoot.setAttribute("title", "Back to " + stapel[0].titel);
    setCrumb.hidden = false;
    /* Let op: .hidden is een eigenschap van HTMLElement, niet van SVG. Op een
       <svg> moet je het attribuut zetten, anders gebeurt er niets. */
    setIcon.setAttribute("hidden", "");
  }

  /* Laat een subpagina zien. Los van openSetSub, want terugkomen op een
     subpagina mag niets aan de stapel toevoegen. */
  function toonSub(sub, titel, lead) {
    var open = document.querySelector("[data-set-view]:not([hidden])");
    if (open) open.hidden = true;
    setSubs.forEach(function (v) { v.hidden = v.dataset.setSub !== sub; });
    /* De knoppen van de pagina erboven horen hier niet meer; een subpagina
       met eigen knoppen zet ze met data-sub-tools. */
    setTools.forEach(function (el) { el.hidden = el.dataset.subTools !== sub; });
    /* Een pagina die om je aandacht vraagt (afrekenen) krijgt de volle breedte:
       de settingsnavigatie ernaast leidt daar alleen maar van af. */
    var vol = document.querySelector('[data-set-sub="' + sub + '"]');
    if (vol && vol.hasAttribute("data-sub-full")) root.dataset.settingsFull = "on";
    else delete root.dataset.settingsFull;
    /* Een pagina die alleen een bericht is (de bevestiging na een aankoop)
       heeft geen kop nodig: er valt niets te benoemen en nergens heen te
       gaan behalve de knop die er staat. */
    if (vol && vol.hasAttribute("data-sub-bare")) root.dataset.settingsBare = "on";
    else delete root.dataset.settingsBare;

    /* Een subpagina mag een eigen stand naast de titel zetten. */
    setBadge.textContent = (vol && vol.dataset.subBadge) || "";
    setBadge.hidden = !setBadge.textContent;

    toonKruimel();
    setTitle.textContent = titel;
    setLead.textContent = lead || "";
    setLead.hidden = !lead;
    if (resetWiz) resetWiz(1);
    overlay.scrollTop = 0;
  }

  function openSetSub(sub, titel, lead) {
    stapel.push({ titel: setTitle.textContent, sub: huidigeSub(),
                  lead: setLead.hidden ? "" : setLead.textContent });
    toonSub(sub, titel, lead);
  }

  /* Alles dicht: terug naar de settings-pagina zelf. */
  function closeSetSub() {
    if (!stapel.length) return;
    var onderste = stapel[0];
    stapel.length = 0;
    setSubs.forEach(function (v) { v.hidden = true; });
    delete root.dataset.settingsFull;
    delete root.dataset.settingsBare;
    setCrumb.hidden = true;
    setIcon.removeAttribute("hidden");
    setTitle.textContent = onderste.titel;
    setLead.hidden = true;
    setBadge.hidden = true;
  }

  /* Het icoon van het kruimelpad slaat alle tussenstappen over: terug naar de
     settings-pagina waar je begon. */
  function naarSetPagina() {
    var onderste = stapel[0];
    if (!onderste) return;
    stapel.length = 0;
    setSubs.forEach(function (v) { v.hidden = true; });
    delete root.dataset.settingsFull;
    delete root.dataset.settingsBare;
    setCrumb.hidden = true;
    setIcon.removeAttribute("hidden");
    setLead.hidden = true;
    setBadge.hidden = true;
    var actief = setNav.querySelector(".nav__item.is-active");
    if (actief) showSetPage(actief.dataset.set, onderste.titel, actief.dataset.icon);
  }

  /* Een stap terug: naar de subpagina eronder, of naar de settings-pagina.
     Geeft terug of er echt iets terugging, zodat de mobiele terugknop weet of
     hij daarna nog naar de lijst moet. */
  function backFromSub() {
    var terug = stapel.pop();
    if (!terug) return false;
    if (terug.sub) { toonSub(terug.sub, terug.titel, terug.lead); return true; }
    stapel.length = 0;
    setSubs.forEach(function (v) { v.hidden = true; });
    delete root.dataset.settingsFull;
    delete root.dataset.settingsBare;
    setCrumb.hidden = true;
    setIcon.removeAttribute("hidden");
    setLead.hidden = true;
    setBadge.hidden = true;
    var actief = setNav.querySelector(".nav__item.is-active");
    if (actief) showSetPage(actief.dataset.set, terug.titel, actief.dataset.icon);
    return true;
  }

  overlay.addEventListener("click", function (e) {
    var rij = e.target.closest("[data-sub]");
    if (rij) {
      /* Een rij die in de kaart van een andere pagina staat hangt in het
         kruimelpad onder die pagina, niet onder de pagina waar je hem
         toevallig aanklikt. Zo komt Payment methods onder Online payments te
         staan, waar het ook thuishoort, en loopt terug langs diezelfde weg. */
      if (rij.dataset.subVia) openSetSub(rij.dataset.subVia, rij.dataset.subViaTitle);
      openSetSub(rij.dataset.sub, rij.dataset.subTitle, rij.dataset.subLead);
      return;
    }
    if (e.target.closest("#set-crumb-root")) { naarSetPagina(); return; }
    if (e.target.closest("#set-crumb-name")) backFromSub();
  });

  /* ---- Stappenformulier binnen een subpagina ------------------------------
     Eén of meer kaarten per stap; de teller en de balk volgen de actieve stap. */
  var wiz = document.getElementById("pay-wiz");
  /* Buiten het blok gedeclareerd zodat openSetSub het formulier kan
     terugzetten als je de wizard opnieuw binnenkomt. */
  var resetWiz = null;
  /* Waar je nu staat in de aanvraag. Blokken verderop moeten dat kunnen
     opvragen zonder de wizard te verzetten. */
  var wizStapNu = null;

  if (wiz) {
    var wizNu      = document.getElementById("wiz-now");
    var wizTotaal  = document.getElementById("wiz-total");
    var wizBalk    = document.getElementById("wiz-bar");
    var wizTrack   = wizBalk.parentNode;
    var wizVorige  = document.getElementById("wiz-back");
    var wizVolgende = document.getElementById("wiz-next");
    var stap = 1;

    /* Welke stappen er zijn hangt van de rechtsvorm af: een eenmanszaak heeft
       maar een betrokkene, dus de stap waarin je er meer toevoegt bestaat daar
       niet. De reeks wordt daarom elke keer opnieuw bepaald, en de teller telt
       de stappen die je werkelijk langsgaat. */
    function wizReeks() {
      var reeks = [];
      wiz.querySelectorAll(".card[data-step]").forEach(function (kaart) {
        var n = Number(kaart.dataset.step);
        if (kaart.dataset.off === "ja") return;
        if (reeks.indexOf(n) === -1) reeks.push(n);
      });
      return reeks.sort(function (a, b) { return a - b; });
    }

    function toonStap(n) {
      /* De samenvatting krijgt een blok per betrokkene uit stap 3; die blokken
         bestaan pas als je hier komt, dus eerst bijwerken. Dat gebeurt met een
         bericht, want de betrokkenen worden verderop in dit bestand geregeld. */
      document.dispatchEvent(new CustomEvent("wiz-stap", { detail: n }));

      var reeks = wizReeks();
      if (!reeks.length) return;
      /* Een stap die er in deze rechtsvorm niet is: pak de eerstvolgende. */
      if (reeks.indexOf(n) === -1) {
        var hoger = reeks.filter(function (s) { return s >= n; });
        n = hoger.length ? hoger[0] : reeks[reeks.length - 1];
      }
      stap = n;
      var i = reeks.indexOf(stap);

      /* Opnieuw opzoeken: er kunnen blokken bij gekomen zijn. */
      wiz.querySelectorAll("[data-step]").forEach(function (kaart) {
        var anders = Number(kaart.dataset.step) !== stap;
        /* Van de twee betrokkenen-kaarten hoort er maar een bij de rechtsvorm
           die in stap 1 gekozen is. */
        kaart.hidden = anders || kaart.dataset.off === "ja";
      });
      wizNu.textContent = i + 1;
      wizTotaal.textContent = reeks.length;
      wizBalk.style.width = ((i + 1) / reeks.length * 100) + "%";
      wizTrack.setAttribute("aria-valuenow", i + 1);
      wizTrack.setAttribute("aria-valuemax", reeks.length);
      wizVorige.hidden = i === 0;
      /* Laatste stap rondt af in plaats van door te gaan. */
      wizVolgende.textContent = i === reeks.length - 1 ? "Submit for verification" : "Next";
      /* Een vakje dat nog openstond hoort dicht als je de stap opnieuw ziet. */
      wiz.querySelectorAll(".rev").forEach(function (vak) { zetRev(vak, false); });
      zetStapKlaar();
      overlay.scrollTop = 0;
    }

    /* Doorlopen kan pas als de stap af is: elk gevraagd veld ingevuld, en op
       de laatste stap ook elk stuk aangeleverd en de overeenkomst getekend.
       Zo kom je niet aan het eind met gaten in je aanvraag. */
    /* Een KVK-nummer is precies acht cijfers. Dat is hier te controleren
       zonder het handelsregister; of het nummer ook bestaat, blijkt pas bij
       de koppeling na het opslaan. */
    var KVK_VORM = /^\d{8}$/;
    var kvkVeld  = document.getElementById("biz-kvk");
    var kvkFout  = document.getElementById("biz-kvk-error");

    function kvkGoed() { return !kvkVeld || KVK_VORM.test(kvkVeld.value.trim()); }

    if (kvkVeld) {
      kvkVeld.addEventListener("input", function () {
        /* Het veld is numeriek, dus geplakte punten, spaties of letters
           worden stil weggehaald in plaats van afgekeurd. */
        var schoon = kvkVeld.value.replace(/\D/g, "").slice(0, 8);
        if (schoon !== kvkVeld.value) kvkVeld.value = schoon;
        kvkFout.hidden = true;
        kvkVeld.classList.remove("input--error");
      });

      /* Pas melden als je het veld verlaat: tijdens het typen zijn vier
         cijfers nog geen fout, alleen nog niet af. */
      kvkVeld.addEventListener("blur", function () {
        var fout = !!kvkVeld.value.trim() && !kvkGoed();
        kvkFout.hidden = !fout;
        kvkVeld.classList.toggle("input--error", fout);
      });
    }

    function stapKlaar() {
      var persVak = document.getElementById("person-form");
      /* Het veldenvak van een betrokkene telt alleen mee in de stap over
         jezelf; sta je in de lijst iemand te bewerken, dan hoort dat vak bij
         die regel en niet bij de stap. */
      var persTelt = persVak && persVak.classList.contains("persform--kaal") && !persVak.hidden;
      var klaar = true;

      wiz.querySelectorAll(".card[data-step]:not([hidden]) [required]").forEach(function (veld) {
        if (veld.closest("[hidden]")) return;
        if (persVak && persVak.contains(veld) && !persTelt) return;
        if (!String(veld.value).trim()) klaar = false;
      });

      /* Leeg wordt hierboven al afgevangen; dit vangt een nummer dat wel
         ingevuld is maar nog geen acht cijfers telt. Alleen zolang het veld
         zichtbaar is, net als de lus hierboven. */
      if (kvkVeld && !kvkVeld.closest("[hidden]") && !kvkGoed()) klaar = false;

      /* De laatste stap: alle stukken binnen en getekend. */
      var reeks = wizReeks();
      if (reeks.indexOf(stap) === reeks.length - 1) {
        wiz.querySelectorAll("[data-doc] [data-doc-file]").forEach(function (el) {
          if (el.hidden) klaar = false;
        });
        var stand = document.querySelector("[data-sign-state]");
        if (stand && stand.textContent !== "Sent") klaar = false;
      }
      return klaar;
    }

    function zetStapKlaar() {
      /* Bij het bijwerken van een afgekeurde aanvraag bepaalt die code de
         knop; dan blijven we eraf. */
      if (wiz.classList.contains("is-update")) return;
      wizVolgende.disabled = !stapKlaar();
    }

    wiz.addEventListener("input", zetStapKlaar);
    wiz.addEventListener("change", zetStapKlaar);
    document.addEventListener("upload-stand", zetStapKlaar);
    document.addEventListener("wiz-klaar", zetStapKlaar);

    /* Een stap verder of terug in de reeks, niet in de nummering. */
    function schuif(richting) {
      var reeks = wizReeks();
      var i = reeks.indexOf(stap) + richting;
      if (i >= 0 && i < reeks.length) toonStap(reeks[i]);
      return i < reeks.length;
    }

    wizVorige.addEventListener("click", function () { schuif(-1); });

    /* Andersom kan ook: een blok elders vraagt om een stap, bijvoorbeeld het
       potlood in de samenvatting dat je terugbrengt naar de betrokkenen. */
    document.addEventListener("wiz-ga", function (e) { toonStap(e.detail); });
    wizVolgende.addEventListener("click", function () {
      var reeks = wizReeks();
      if (reeks.indexOf(stap) < reeks.length - 1) { schuif(1); return; }
      backFromSub();
      /* De aanvraag is de deur uit; de betaalpagina laat vanaf nu zien wat je
         te regelen hebt in plaats van waarom je zou beginnen. */
      zetBetaalStand("on");
      startVerificatie();
      showToast("Details submitted for verification");
    });

    /* Het potlood klapt hetzelfde vakje open als formulier: je wijzigt het
       gegeven waar het staat, in plaats van zes stappen terug te lopen. */
    function zetRev(vak, bewerken) {
      var lees = vak.querySelector(".rev__read");
      var vorm = vak.querySelector(".rev__form");
      /* Niet elk vak in deze stijl heeft een lees- en een schrijfstand: het
         vak waarin je een betrokkene invult is er altijd een om te vullen. */
      if (!lees || !vorm) return;
      lees.hidden = bewerken;
      vorm.hidden = !bewerken;
    }

    wiz.addEventListener("click", function (e) {
      var pen = e.target.closest(".rev__pen");
      if (pen) { zetRev(pen.closest(".rev"), true); return; }
      var stop = e.target.closest(".rev__cancel");
      if (stop) { zetRev(stop.closest(".rev"), false); return; }
      var bewaar = e.target.closest(".rev__save");
      if (bewaar) { zetRev(bewaar.closest(".rev"), false); showToast("Changes saved"); }
    });

    resetWiz = toonStap;
    wizStapNu = function () { return stap; };
    toonStap(1);
  }

  /* ========================================================================
     4. SAVE BAR — verschijnt zodra er iets wijzigt in de overlay
     ======================================================================== */
  /* De savebar deelt zijn plek in de header met de zoekbalk; de schakelaar op
     <html> bepaalt wie er staat (zie [data-savebar] in de CSS). */
  function setSavebar(open) {
    savebar.hidden = !open;
    root.dataset.savebar = open ? "open" : "closed";
  }

  /* De balk staat een keer in de kop en wordt door meer dan een scherm
     gebruikt. De algemene afhandeling hieronder bewaart wat er in de
     instellingen staat; een scherm dat zelf weet wat bewaren daar betekent
     neemt de balk zolang over. Zonder dat zou Save twee dingen doen en zou
     er twee keer een melding komen. */
  var savebarEigenaar = null;
  function savebarClaim(wie) { savebarEigenaar = wie; }
  function savebarVrij() {
    setSavebar(false);
    /* Pas een tik later loslaten. Save van een eigen scherm sluit dat scherm,
       en dat gebeurt midden in het klikje: de andere afhandelingen komen nog
       langs en moeten nog zien dat de balk vergeven was. Anders bewaren zij
       er alsnog overheen en staat er een tweede melding. */
    setTimeout(function () { savebarEigenaar = null; }, 0);
  }
  /* Zoeken en filteren verandert niets aan de zaak, alleen aan wat je ziet:
     een postcode opzoeken of een rekening terugvinden hoort dus niet in de
     balk. Dat gebeurt in een zoekbalk, in de kop van een lijst of in een
     sorteermenu; alles daarbinnen laat de balk met rust. */
  var ZOEKPLEKKEN = ".psearch, .panel__head, .sort__menu";

  function zoekGebaar(e) {
    if (!e || !e.target || !e.target.closest) return false;
    return !!e.target.closest(ZOEKPLEKKEN) || e.target.type === "search";
  }

  /* Onthoudt wat er te bewaren valt, zodat de melding na Save kan benoemen
     waar het over ging. */
  var saveLabel = "Changes";
  /* Een besturing die zelf al een hele zin oplevert ("Dutch is now the default
     language") zet die hier neer; anders maakt de savebar er "<pagina> saved"
     van. Leeg na elke andere wijziging, want dan slaat die zin nergens meer op. */
  var saveZin = "";
  function markUnsaved(label) { saveLabel = label; saveZin = ""; setSavebar(true); }
  function markUnsavedZin(zin) { saveZin = zin; setSavebar(true); }

  /* Wat in een eigen vakje met Cancel en Save staat bewaart zichzelf, wat
     meteen geldt (data-instant) hoeft er niet om te vragen, en de onboarding
     heeft onderaan zijn eigen knoppen. In al die gevallen zwijgt de balk. */
  function showSavebar(e) {
    /* Terugzetten gebeurt met dezelfde gebeurtenissen als wijzigen; zonder
       deze regel zou Discard de balk meteen weer aanzetten. */
    if (herstelt) return;
    if (e && e.target.closest && e.target.closest(".rev__form, [data-instant], .wiz")) return;
    if (zoekGebaar(e)) return;
    if (root.dataset.settings === "open") markUnsaved(setTitle.textContent);
  }

  /* ---- Discard zet terug wat je hebt veranderd ---------------------------
     Een schakelaar die omstaat is pas echt als je bewaart, dus moet hij bij
     Discard terugspringen. Wat de stand was bij het laatst bewaren ligt vast
     in een momentopname; die vernieuwt bij elke Save. Zoekvelden tellen niet
     mee -- die veranderen niets -- en wat meteen geldt evenmin: dat is al
     gebeurd en valt hier niet meer terug te draaien. */
  var standen = new Map();
  var herstelt = false;

  function besturingen() {
    return [].filter.call(overlay.querySelectorAll("input, select, textarea"), function (el) {
      return el.type !== "search" && !el.closest(ZOEKPLEKKEN) && !el.closest("[data-instant]");
    });
  }

  function legStandenVast() {
    standen.clear();
    besturingen().forEach(function (el) {
      standen.set(el, el.type === "checkbox" || el.type === "radio" ? el.checked : el.value);
    });
  }

  function zetStandenTerug() {
    herstelt = true;
    standen.forEach(function (waarde, el) {
      /* Een rij die ondertussen weg is hoeft niets terug te krijgen. */
      if (!el.isConnected) return;
      var vink = el.type === "checkbox" || el.type === "radio";
      if (vink ? el.checked === waarde : el.value === waarde) return;
      if (vink) el.checked = waarde;
      else el.value = waarde;
      /* De pagina luistert mee om zichzelf bij te werken; zonder dat springt
         alleen de besturing terug en blijft de tekst ernaast staan. */
      el.dispatchEvent(new Event(vink || el.tagName === "SELECT" ? "change" : "input", { bubbles: true }));
    });
    herstelt = false;
  }

  legStandenVast();
  function hideSavebar() { setSavebar(false); }

  /* Weg willen terwijl er iets niet bewaard is. De balk trilt in plaats van
     stil te verdwijnen: zo raak je niet kwijt wat je net hebt gezet zonder
     het te merken. Antwoorden hoeft niet -- Discard en Save staan er al.
     Opnieuw toevoegen pakt alleen als de browser er tussendoor naar gekeken
     heeft, vandaar het meten van offsetWidth. */
  function savebarTrilt() {
    if (root.dataset.savebar !== "open") return false;
    savebar.classList.remove("savebar--trilt");
    void savebar.offsetWidth;
    savebar.classList.add("savebar--trilt");
    return true;
  }
  savebar.addEventListener("animationend", function (e) {
    if (e.animationName === "savebar-trilt") savebar.classList.remove("savebar--trilt");
  });

  overlay.addEventListener("change", showSavebar);
  overlay.addEventListener("input", showSavebar);
  savebar.addEventListener("click", function (e) {
    if (savebarEigenaar) return;
    var actie = e.target.closest("[data-save]");
    if (!actie) return;
    if (actie.dataset.save === "save") {
      /* Vanaf nu is dit de stand waar Discard naar teruggaat. */
      legStandenVast();
      /* De melding benoemt wat er bewaard is; de settings-kop weet dat al. */
      showToast(saveZin || saveLabel + " saved");
    } else {
      zetStandenTerug();
    }
    hideSavebar();
    saveZin = "";
  });

  /* ---- Tafelreserveringen (settings) --------------------------------------
     Drie standen: uit, vaste tijdvakken, of elke begintijd per kwartier.
     Alleen de kaarten waarvan data-res-modes de gekozen stand noemt zijn te
     zien. De savebar en Discard komen van de settings zelf; alleen de
     tijdvakken die je toevoegt of weghaalt moet deze pagina zelf terugzetten,
     want die momentopname kent alleen velden die er al waren. */
  var resView = document.querySelector('[data-set-view="reservations"]');

  if (resView) {
    var resKaarten = resView.querySelectorAll("[data-res-modes]");
    var resVakDagen = resView.querySelectorAll(".resslots");
    var resVakVast = [];

    function resStand() {
      var gekozen = resView.querySelector('input[name="res-mode"]:checked');
      return gekozen ? gekozen.value : "off";
    }
    function zetResStand() {
      var stand = resStand();
      resKaarten.forEach(function (k) {
        k.hidden = k.dataset.resModes.split(" ").indexOf(stand) < 0;
      });
    }

    function zetResDag(dag) {
      dag.classList.toggle("is-off", !dag.querySelector("[data-res-day]").checked);
    }

    /* Tot moet na vanaf liggen; tijden zijn "HH:MM", dus tekst vergelijken
       is chronologisch. Het rode veld zegt dat er iets niet klopt. */
    function zetResTijd(shift) {
      var v = shift.querySelectorAll(".time");
      var fout = v[0].value && v[1].value && v[1].value <= v[0].value;
      v[1].classList.toggle("time--error", !!fout);
      if (fout) v[1].setAttribute("aria-invalid", "true"); else v[1].removeAttribute("aria-invalid");
    }

    function resMin(t) { var d = t.split(":"); return +d[0] * 60 + +d[1]; }
    function resTijd(m) { return ("0" + Math.floor(m / 60)).slice(-2) + ":" + ("0" + m % 60).slice(-2); }

    /* Een nieuw tijdvak: naam van de dag uit de rij, de rest uit een sjabloon. */
    function maakResVak(dag, van, tot) {
      var naam = dag.querySelector(".resday__name").textContent;
      var rij = document.createElement("div");
      rij.className = "shift resslot";
      rij.innerHTML =
        '<input class="input time" type="time" aria-label="' + naam + ' slot start" />' +
        '<span class="shift__dash" aria-hidden="true">&ndash;</span>' +
        '<input class="input time" type="time" aria-label="' + naam + ' slot end" />' +
        '<button class="icon-btn resslot__del" type="button" aria-label="Remove this ' + naam + ' slot">' +
        '<svg class="icon" aria-hidden="true"><use href="#i-trash"/></svg></button>';
      var v = rij.querySelectorAll(".time");
      v[0].value = van; v[1].value = tot;
      zetResTijd(rij);
      return rij;
    }

    function resVakkenVast() {
      resVakVast = [];
      resVakDagen.forEach(function (lijst) {
        resVakVast.push([].map.call(lijst.querySelectorAll(".resslot"), function (r) {
          var v = r.querySelectorAll(".time");
          return [v[0].value, v[1].value];
        }));
      });
    }
    function resVakkenTerug() {
      resVakDagen.forEach(function (lijst, i) {
        var dag = lijst.closest(".resday");
        lijst.textContent = "";
        resVakVast[i].forEach(function (vak) { lijst.appendChild(maakResVak(dag, vak[0], vak[1])); });
      });
    }

    /* Toevoegen begint waar het laatste vak ophoudt, twee uur lang, en niet
       voorbij middernacht. De wijziging loopt via een change-event, zodat de
       savebar van de settings hem net zo oppikt als elke andere. */
    resView.addEventListener("click", function (e) {
      var plus = e.target.closest("[data-res-add]");
      var weg = e.target.closest(".resslot__del");
      if (plus) {
        var dag = plus.closest(".resday");
        var lijst = dag.querySelector(".resslots");
        var laatste = lijst.querySelector(".resslot:last-child .time:last-of-type");
        var van = laatste && laatste.value ? resMin(laatste.value) : 17 * 60;
        if (van > 22 * 60) van = 22 * 60;
        var rij = maakResVak(dag, resTijd(van), resTijd(Math.min(van + 120, 23 * 60 + 59)));
        lijst.appendChild(rij);
        rij.querySelector(".time").focus();
        rij.querySelector(".time").dispatchEvent(new Event("change", { bubbles: true }));
      } else if (weg) {
        var vakLijst = weg.closest(".resslots");
        var volgende = weg.closest(".resday").querySelector("[data-res-add]");
        weg.closest(".resslot").remove();
        /* Leeg is echt leeg, zodat :empty de regel No slots yet laat zien. */
        if (!vakLijst.querySelector(".resslot")) vakLijst.textContent = "";
        volgende.focus();
        volgende.dispatchEvent(new Event("change", { bubbles: true }));
      }
    });

    resView.addEventListener("change", function (e) {
      if (e.target.name === "res-mode") zetResStand();
      var dag = e.target.closest(".resday");
      if (dag) zetResDag(dag);
    });
    resView.addEventListener("input", function (e) {
      var shift = e.target.closest(".shift");
      if (shift) zetResTijd(shift);
    });

    /* Draait na de savebar van de settings: die zet de velden terug, deze
       daarna de lijst met tijdvakken. */
    savebar.addEventListener("click", function (e) {
      var actie = e.target.closest("[data-save]");
      if (!actie || resView.hidden) return;
      if (actie.dataset.save === "save") resVakkenVast(); else resVakkenTerug();
    });

    resView.querySelectorAll(".resday").forEach(zetResDag);
    resView.querySelectorAll(".shift").forEach(zetResTijd);
    zetResStand();
    resVakkenVast();
  }

  /* ---- Open voor bestellingen --------------------------------------------
     De schakelaar bovenaan het dashboard. Hij zegt in woorden wat hij doet:
     de kleur alleen is geen boodschap, en groen tegen grijs is op een
     telefoon in de zon nauwelijks te zien. */
  (function () {
    var takingKaart = document.getElementById("taking-orders");
    if (!takingKaart) return;

    /* Het aantal komt van dezelfde plek als het getal in de zijbalk, zodat de
       twee niet uit elkaar kunnen lopen. */
    var teller = document.querySelector('.nav__item[data-page="orders"] .nav__count');
    var open = takingKaart.querySelector("[data-open-orders]");
    if (teller && open) open.textContent = teller.textContent.trim();
  })();

  /* ========================================================================
     5. SETUP-GUIDE — accordeon: er staat er hooguit één open
     ======================================================================== */
  var steps = document.querySelector(".steps");

  if (steps) {
    steps.addEventListener("click", function (e) {
      var title = e.target.closest(".step__title");
      if (!title) return;

      var step = title.closest(".step");
      var wasOpen = step.classList.contains("is-open");

      steps.querySelectorAll(".step").forEach(function (el) {
        el.classList.remove("is-open");
        el.querySelector(".step__title").setAttribute("aria-expanded", "false");
      });

      /* Nogmaals op de open stap klikken klapt hem weer dicht. */
      if (!wasOpen) {
        step.classList.add("is-open");
        title.setAttribute("aria-expanded", "true");
      }
    });
  }

  /* ========================================================================
     6. TOAST — korte bevestiging, verdwijnt vanzelf
     ======================================================================== */
  var toast     = document.getElementById("toast");
  var toastText = document.getElementById("toast-text");
  var toastTimer = null;

  function showToast(bericht) {
    toastText.textContent = bericht;
    toast.hidden = false;

    /* Staat er al een melding, dan moet de animatie opnieuw beginnen; anders
       verschijnt de nieuwe tekst zonder dat er iets lijkt te gebeuren. */
    toast.style.animation = "none";
    void toast.offsetWidth;
    toast.style.animation = "";

    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, 4000);
  }

  function hideToast() {
    clearTimeout(toastTimer);
    toastTimer = null;
    toast.hidden = true;
  }

  /* ---- Taalkeuzes met de Save-knop ----------------------------------------
     Twee lijstjes die hetzelfde werken: de taal van de winkel (wat de gast
     ziet) en de taal van dit dashboard (alleen voor jou). Terugkiezen wat er
     al stond laat de balk weer verdwijnen, want dan is er niets te bewaren. */
  var TAALGROEPEN = {
    "admin-lang": { zin: function (v) { return "This dashboard is now in " + v; } }
  };

  function taalKeuze(naam) { return document.querySelector('[name="' + naam + '"]:checked'); }

  Object.keys(TAALGROEPEN).forEach(function (naam) {
    TAALGROEPEN[naam].bewaard = (taalKeuze(naam) || {}).value;
  });

  document.addEventListener("change", function (e) {
    var groep = TAALGROEPEN[e.target.name];
    if (!groep) return;
    if (e.target.value === groep.bewaard) { hideSavebar(); return; }
    markUnsavedZin(groep.zin(e.target.value));
  });

  /* Save legt de keuze vast; Discard zet het rondje terug waar het stond,
     anders staat er een keuze in beeld die niet bewaard is. */
  savebar.addEventListener("click", function (e) {
    var actie = e.target.closest("[data-save]");
    if (!actie) return;
    Object.keys(TAALGROEPEN).forEach(function (naam) {
      var groep = TAALGROEPEN[naam];
      if (actie.dataset.save === "save") {
        var gekozen = taalKeuze(naam);
        if (gekozen) groep.bewaard = gekozen.value;
        return;
      }
      var terug = document.querySelector('[name="' + naam + '"][value="' + groep.bewaard + '"]');
      if (terug) terug.checked = true;
    });
  });

  /* ---- Gegevens bijwerken na een afwijzing --------------------------------
     Dezelfde controlestap, maar dan als opdracht: wat klopt er niet en welk
     stuk ontbreekt nog. De knop Update op de betaalpagina komt hier binnen;
     Complete account setup zet de stand terug naar de eerste aanvraag.
     Opnieuw versturen kan pas als het ontbrekende document er is en de
     gegevens opnieuw zijn opgeslagen. */
  /* Bijwerken begint bij de samenvatting, dus bij een lege wizard staan daar
     alleen lege secties. Dan is niet te zien hoe een betrokkene eruitziet als
     hij al in orde is. Vandaar deze demogegevens: alleen als er nog niets is
     ingevuld, zodat eigen invoer blijft staan. */
  function vulDemoAanvraag() {
    var vorm = document.getElementById("biz-legal");
    /* De bedrijfsnaam en de geboortedatum staan standaard leeg; is er een
       ingevuld, dan is de aanvraag van de gebruiker en blijft die met rust. */
    var naam = document.getElementById("biz-name");
    var dob = document.getElementById("rep-dd");
    if (!vorm || !naam || !dob) return;
    if (naam.value.trim() || dob.value.trim()) return;

    /* Een eenmanszaak heeft een eigenaar en geen lijst; die ene persoon komt
       dan uit deze velden en wordt vanzelf de sectie in de samenvatting. */
    vorm.value = "Sole proprietorship (eenmanszaak)";
    vorm.dispatchEvent(new Event("change", { bubbles: true }));

    var demo = {
      "rep-first": "Serdar", "rep-last": "Orman",
      "rep-dd": "12", "rep-mm": "04", "rep-yyyy": "1992",
      "rep-mail": "serdarorman74@gmail.com",
      "rep-street": "Tochtstraat 40", "rep-zip": "3036 SK", "rep-city": "Rotterdam"
    };
    Object.keys(demo).forEach(function (id) {
      var el = document.getElementById(id);
      if (el && !el.value.trim()) el.value = demo[id];
    });
  }

  /* Is dit stuk in orde? Dat is zo zodra er iets is aangeleverd, en bij het
     bijwerken ook als het al eerder is goedgekeurd (data-doc-ok). De knop
     Submit, het rode teken en het tekenen kijken alle drie hiernaar. */
  function stukInOrde(rij) {
    var stuk = rij.querySelector("[data-doc-file]");
    if (stuk && !stuk.hidden) return true;
    var wiz = document.getElementById("pay-wiz");
    return !!(wiz && wiz.classList.contains("is-update") && rij.hasAttribute("data-doc-ok"));
  }

  function zetWizardStand(update) {
    var wizVak = document.getElementById("pay-wiz");
    if (!wizVak) return;
    if (update) vulDemoAanvraag();
    wizVak.classList.toggle("is-update", update);
    delete wizVak.dataset.bijgewerkt;

    /* De vertegenwoordiger is al in orde; dat blok mag dicht. */
    var repKop = wizVak.querySelector("[aria-controls=\"review-rep\"]");
    var repVak = document.getElementById("review-rep");
    if (repKop && repVak) {
      repKop.setAttribute("aria-expanded", update ? "false" : "true");
      repVak.hidden = update;
    }

    /* Een document dat nog niet is aangeleverd, valt op met een rood teken. */
    wizVak.querySelectorAll("[data-doc]").forEach(function (rij) {
      if (stukInOrde(rij)) return;
      rij.querySelector(".row__icon use").setAttribute("href", update ? "#i-alert" : "#i-file");
      rij.querySelector(".row__icon").classList.toggle("row__icon--alert", update);
    });

    /* Welke stukken meetellen verandert mee met de stand, dus de overeenkomst
       moet opnieuw kijken of er getekend kan worden. */
    document.dispatchEvent(new CustomEvent("upload-stand"));
  }

  function zetUpdateKlaar() {
    var wizVak = document.getElementById("pay-wiz");
    var knop = document.getElementById("wiz-next");
    if (!wizVak || !knop) return;
    /* Buiten het bijwerken bepaalt de stap zelf of je verder mag; dat wordt
       elders geregeld, dus laat de knop daar met rust. */
    if (!wizVak.classList.contains("is-update")) {
      document.dispatchEvent(new CustomEvent("wiz-klaar"));
      return;
    }
    /* Opnieuw versturen mag zodra elk gevraagd stuk er is en de gegevens
       opnieuw zijn opgeslagen. Welke stukken dat zijn hangt van de stap af,
       dus we kijken naar de regels die er staan. */
    var stukken = wizVak.querySelectorAll("[data-doc]");
    var compleet = [].every.call(stukken, stukInOrde);
    knop.textContent = "Submit information";
    knop.disabled = !(compleet && wizVak.dataset.bijgewerkt === "ja");
  }

  document.addEventListener("click", function (e) {
    var knop = e.target.closest("[data-sub=\"payments-setup\"]");
    if (!knop) return;
    var update = knop.hasAttribute("data-update");
    zetWizardStand(update);
    /* Bijwerken begint bij de controlestap, niet bij stap een. */
    if (update && resetWiz) resetWiz(99);
    zetUpdateKlaar();
  });

  document.addEventListener("click", function (e) {
    var wizVak = document.getElementById("pay-wiz");
    if (!wizVak) return;
    /* Opslaan in het blok van de zaak telt als bijgewerkt; een aangeleverd
       document telt vanzelf mee via de regel zelf. */
    if (e.target.closest("#review-business .rev__save")) wizVak.dataset.bijgewerkt = "ja";
    if (e.target.closest("#doc-done")) {
      /* Aangeleverd: de rode markering hoort weg, ook al komt er geen vinkje. */
      wizVak.querySelectorAll("[data-doc]").forEach(function (rij) {
        if (rij.querySelector("[data-doc-file]").hidden) return;
        rij.querySelector(".row__icon use").setAttribute("href", "#i-file");
        rij.querySelector(".row__icon").classList.remove("row__icon--alert");
      });
    }
    if (e.target.closest("#review-business .rev__save") || e.target.closest("#doc-done")) zetUpdateKlaar();
    /* Verstuurd: de opdracht is voorbij, de wizard staat weer normaal. */
    if (e.target.closest("#wiz-next") && wizVak.classList.contains("is-update")) {
      zetWizardStand(false);
      zetUpdateKlaar();
    }
  });

  /* ---- Uitbetaalrekening wijzigen ----------------------------------------
     Eerst het volledige IBAN van de huidige rekening, dan het nieuwe. Save
     gaat aan zodra beide zijn ingevuld; klopt het oude niet, dan zegt het
     veld dat en wordt er niets bewaard. Spaties en kleine letters tellen
     niet mee, zoals een IBAN meestal wordt overgetypt. */
  var bankOud = document.getElementById("bank-old");

  if (bankOud) {
    var bankNieuw = document.getElementById("bank-nr");
    var bankBewaar = document.getElementById("bank-save");
    var bankFout = document.getElementById("bank-old-error");
    var HUIDIG_IBAN = "NL91ABNA0417164300";
    var ibanKaal = function (v) { return v.replace(/\s+/g, "").toUpperCase(); };

    function zetBankKlaar() {
      bankBewaar.disabled = !(ibanKaal(bankOud.value) && ibanKaal(bankNieuw.value));
    }

    bankOud.addEventListener("input", function () {
      bankFout.hidden = true;
      bankOud.classList.remove("input--error");
      zetBankKlaar();
    });
    bankNieuw.addEventListener("input", zetBankKlaar);

    bankBewaar.addEventListener("click", function () {
      if (ibanKaal(bankOud.value) !== HUIDIG_IBAN) {
        bankFout.hidden = false;
        bankOud.classList.add("input--error");
        bankOud.focus();
        return;
      }
      bankOud.value = "";
      bankNieuw.value = "";
      zetBankKlaar();
      backFromSub();
      showToast("Bank account changed");
    });
  }

  /* ---- Documenten uploaden in de controlestap -----------------------------
     Een venster voor alle drie de documenten. Per soort staat hier welke
     gegevens er letterlijk op moeten staan, welke stukken gelden en welke
     bestanden. Een identiteitsbewijs met twee kanten vraagt twee vakken, voor
     en achter. De vakken komen pas na de keuze, en Done gaat pas aan als elk
     vak een bestand heeft. */
  var docVenster = document.getElementById("doc-dialog");

  if (docVenster) {
    var KVK = "∗∗∗∗1595";
    var ADRES = "Lusthofstraat 27A, 3062 WB Rotterdam, Netherlands";
    var MET_PDF = { accept: ".jpg,.jpeg,.png,.pdf", tekst: "Accepts .jpg, .png, and .pdf",
                    patroon: /\.(jpe?g|png|pdf)$/i, fout: "This file type is not accepted. Use .jpg, .png or .pdf." };
    /* Een ID is een foto van het echte document, geen scan: dus geen pdf. */
    var FOTO = { accept: ".jpg,.jpeg,.png", tekst: "Accepts .jpg and .png",
                 patroon: /\.(jpe?g|png)$/i, fout: "This file type is not accepted. Use a .jpg or .png photo." };
    var SCHERP = "Must be clear, complete and uncropped. Avoid grayscale scans and photos of photos.";
    var TWEE = ["Front", "Back"];

    /* De gegevens die op een stuk moeten staan komen uit de wizard, dus ze
       worden pas opgehaald als je het venster opent. */
    function zaakGegevens() {
      var naam = document.getElementById("biz-name");
      var kvk = document.getElementById("biz-kvk");
      var adres = document.querySelector("[data-sum-address]");
      return {
        naam: (naam && naam.value.trim()) || "Your business",
        kvk: (kvk && kvk.value.trim()) || KVK,
        adres: (adres && adres.textContent.trim()) || ADRES
      };
    }

    var DOC_SOORTEN = {
      business: {
        titel: "Upload Chamber of Commerce extract",
        lead: "Upload a valid government-issued document that includes these exact details:",
        label: "Chamber of Commerce extract",
        uitleg: "An extract from the Chamber of Commerce that shows the details above, no older than three months.",
        gegevens: function () {
          var z = zaakGegevens();
          return [["Registered name", z.naam], ["Chamber of Commerce registration number (KVK)", z.kvk],
                  ["Address", z.adres]];
        },
        keuzes: [{ naam: "Chamber of Commerce extract (KVK)" }, { naam: "Articles of association" },
                 { naam: "VAT registration certificate" }],
        bestand: MET_PDF,
        regel: SCHERP
      },
      ubo: {
        titel: "Upload UBO register extract",
        lead: "Upload the extract that includes these exact details:",
        label: "UBO register extract",
        uitleg: "The extract from the UBO register that shows who the ultimate beneficial owners are. "
              + "A sole proprietorship is not in that register, so it is not asked there.",
        gegevens: function () {
          var z = zaakGegevens();
          return [["Registered name", z.naam], ["Chamber of Commerce registration number (KVK)", z.kvk]];
        },
        keuzes: [{ naam: "UBO register extract" }],
        bestand: MET_PDF,
        regel: SCHERP
      },
      residence: {
        titel: "Upload residential address document",
        lead: "Upload a valid document that includes these exact details:",
        label: "Residential address document",
        uitleg: "A document from the last three months, addressed to you at the address above.",
        gegevens: [["Legal name", "Serdar Orman"], ["Residential address", ADRES]],
        keuzes: [{ naam: "Bank statement" }, { naam: "Government issued letter" }, { naam: "Proof of home insurance" }, { naam: "Utility bill" }],
        bestand: MET_PDF,
        regel: SCHERP
      },
      identity: {
        titel: "Upload identity document",
        lead: "Upload a valid document that includes these exact details:",
        label: "Identity document",
        uitleg: "A valid document with your photo on it, in your own name.",
        gegevens: [["Legal name", "Serdar Orman"], ["Date of birth", "21-06-2000"]],
        notitie: "Submit an original photograph of the ID. Do not submit scans or photocopies.",
        keuzes: [{ naam: "Driver’s license", kanten: TWEE }, { naam: "Dutch aliens document" },
                 { naam: "Identity card", kanten: TWEE }, { naam: "Passport" }, { naam: "Resident permit ID" }],
        bestand: FOTO,
        regel: "Must be clear, complete, in color, and uncropped.",
        regelLink: "See this page for guidance on submitting photo IDs."
      },
      statement: {
        titel: "Upload bank statement",
        lead: "Upload a recent statement that includes these exact details:",
        label: "Bank statement",
        uitleg: "A statement of the business account we pay out to, from the last three months.",
        /* De gegevens komen uit wat er is ingevuld, dus ze worden pas bij het
           openen van het venster opgehaald. */
        gegevens: function () {
          var houder = document.getElementById("bank-holder-shown");
          var adres = document.querySelector("[data-sum-address]");
          return [["Account holder", (houder && houder.textContent.trim()) || "Your business"],
                  ["Business address", (adres && adres.textContent.trim()) || ADRES]];
        },
        keuzes: [{ naam: "Bank statement" }, { naam: "Screenshot from online banking" }],
        bestand: MET_PDF,
        regel: SCHERP
      }
    };

    var doc = function (id) { return document.getElementById(id); };
    var docRij = null;
    var docSoort = null;

    function vakken() { return [].slice.call(doc("doc-drops").querySelectorAll(".docdrop")); }

    /* Done gaat aan als elk vak een bestand heeft. De eisen staan eronder
       zolang er nog iets ontbreekt; een gevuld vak zegt zelf hoe je opnieuw
       uploadt. */
    function zetDocKlaar() {
      var alle = vakken();
      var gekozen = !!doc("doc-type").value;
      var compleet = alle.length > 0 && alle.every(function (v) { return v.bestand; });
      doc("doc-done").disabled = !(gekozen && compleet);
      doc("doc-rule").hidden = !(gekozen && !compleet);
    }

    function docFout(tekst) {
      doc("doc-error-text").textContent = tekst || "";
      doc("doc-error").hidden = !tekst;
    }

    function toonBestand(vak, f) {
      vak.bestand = f;
      vak.querySelector(".drop__empty").hidden = !!f;
      vak.querySelector(".drop__file").hidden = !f;
      vak.querySelector(".drop__again").hidden = !f;
      vak.querySelector(".drop").classList.toggle("drop--filled", !!f);
      if (f) {
        /* Het soort bestand in hoofdletters, zoals op het bestand zelf. */
        var soort = (f.name.split(".").pop() || "").toUpperCase();
        vak.querySelector(".drop__kind").textContent = soort === "JPEG" ? "JPG" : soort;
        vak.querySelector(".drop__name").textContent = f.name;
      }
      /* Leeg, zodat hetzelfde bestand opnieuw kiezen ook weer iets doet. */
      vak.querySelector("input").value = "";
      zetDocKlaar();
    }

    /* Een bestand dat we niet kunnen lezen of dat te groot is, zeggen we
       meteen, niet pas na Done. */
    function neemBestand(vak, f) {
      if (!f) return;
      if (!docSoort.bestand.patroon.test(f.name)) { docFout(docSoort.bestand.fout); return; }
      if (f.size > 20 * 1048576) { docFout("This file is larger than 20 MB."); return; }
      docFout("");
      toonBestand(vak, f);
    }

    function maakVak(kant) {
      var vak = document.createElement("div");
      vak.className = "docdrop";
      vak.innerHTML =
        '<p class="docdrop__side"></p>' +
        '<div class="drop drop--doc">' +
          '<input type="file" hidden />' +
          '<div class="drop__empty"><button class="btn btn--ghost btn--sm" type="button" data-doc-add>Add files</button><p class="drop__hint"></p></div>' +
          '<div class="drop__file" hidden>' +
            '<svg class="icon" aria-hidden="true"><use href="#i-file"/></svg>' +
            '<span class="drop__kind"></span><span class="drop__name"></span>' +
          '</div>' +
        '</div>' +
        '<p class="drop__again" hidden>If the image is not clear, <button class="link link--btn" type="button" data-doc-add>upload the document again</button></p>';
      var zij = vak.querySelector(".docdrop__side");
      if (kant) zij.textContent = kant; else zij.remove();
      var kiezer = vak.querySelector("input");
      kiezer.accept = docSoort.bestand.accept;
      if (kant) kiezer.setAttribute("aria-label", kant + " of the document");
      vak.querySelector(".drop__hint").textContent = docSoort.bestand.tekst;
      vak.bestand = null;

      /* Slepen mag ook: het vak licht op zolang er een bestand boven hangt. */
      var zone = vak.querySelector(".drop");
      ["dragenter", "dragover"].forEach(function (t) {
        zone.addEventListener(t, function (e) { e.preventDefault(); zone.classList.add("is-over"); });
      });
      ["dragleave", "drop"].forEach(function (t) {
        zone.addEventListener(t, function (e) { e.preventDefault(); zone.classList.remove("is-over"); });
      });
      zone.addEventListener("drop", function (e) { neemBestand(vak, e.dataTransfer.files[0]); });
      kiezer.addEventListener("change", function () { neemBestand(vak, this.files[0]); });
      return vak;
    }

    /* Toevoegen en opnieuw uploaden openen allebei de bestandskiezer van dat vak. */
    doc("doc-drops").addEventListener("click", function (e) {
      var vak = e.target.closest(".docdrop");
      if (vak && e.target.closest("[data-doc-add]")) vak.querySelector("input").click();
    });

    document.addEventListener("click", function (e) {
      var knop = e.target.closest("[data-doc-upload]");
      if (!knop) return;
      docRij = knop.closest("[data-doc]");
      docSoort = DOC_SOORTEN[docRij.dataset.doc];

      doc("doc-title").textContent = docSoort.titel;
      doc("doc-lead").textContent = docSoort.lead;
      doc("doc-label").textContent = docSoort.label;
      doc("doc-tip-title").textContent = docSoort.label;
      doc("doc-tip-text").textContent = docSoort.uitleg;

      var feiten = doc("doc-facts");
      feiten.textContent = "";
      /* Sommige stukken lezen hun gegevens uit de pagina, andere staan vast. */
      var feitenLijst = typeof docSoort.gegevens === "function"
        ? docSoort.gegevens() : docSoort.gegevens;
      feitenLijst.forEach(function (paar) {
        var blok = document.createElement("div");
        var dt = document.createElement("dt");
        var dd = document.createElement("dd");
        dt.textContent = paar[0];
        dd.textContent = paar[1];
        blok.append(dt, dd);
        feiten.appendChild(blok);
      });

      var keuze = doc("doc-type");
      keuze.length = 1;
      docSoort.keuzes.forEach(function (k) { keuze.add(new Option(k.naam, k.naam)); });

      doc("doc-note").hidden = !docSoort.notitie;
      doc("doc-note-text").textContent = docSoort.notitie || "";
      doc("doc-rule-text").textContent = docSoort.regel;
      doc("doc-rule-link").textContent = docSoort.regelLink || "";
      doc("doc-rule-link").hidden = !docSoort.regelLink;

      /* Eerst de vakken leegmaken, dan pas de keuze zetten. Andersom wiste dit
         meteen weg wat de change-afhandeling er net had neergezet, waardoor je
         opnieuw moest kiezen voordat de uploadvakken verschenen. En beginnen op
         Select, niet op een optie, zodat je eerste keuze ook echt iets doet. */
      doc("doc-drops").textContent = "";
      doc("doc-drops").hidden = true;
      keuze.value = "";
      keuze.dispatchEvent(new Event("change"));
      docFout("");
      zetDocKlaar();
      docVenster.hidden = false;
      keuze.focus();
    });

    /* De keuze bepaalt hoeveel vakken er komen: een, of twee voor voor- en
       achterkant. Een andere keuze begint met lege vakken. */
    doc("doc-type").addEventListener("change", function () {
      var waarde = this.value;
      var gekozen = docSoort.keuzes.filter(function (k) { return k.naam === waarde; })[0];
      var plek = doc("doc-drops");
      plek.textContent = "";
      docFout("");
      if (gekozen) (gekozen.kanten || [null]).forEach(function (kant) { plek.appendChild(maakVak(kant)); });
      plek.classList.toggle("docdrops--twee", !!(gekozen && gekozen.kanten));
      plek.hidden = !gekozen;
      zetDocKlaar();
    });

    /* Na Done staat onder de titel welk stuk het is, en rechts de bestandsnaam
       met een knop om het opnieuw te doen. Die knop opent hetzelfde venster. */
    doc("doc-done").addEventListener("click", function () {
      docRij.querySelector("[data-doc-file]").textContent = doc("doc-type").value;
      docRij.querySelector("[data-doc-file]").hidden = false;
      var naam = docRij.querySelector("[data-doc-name]");
      naam.textContent = vakken().map(function (v) { return v.bestand.name; }).join(", ");
      naam.title = naam.textContent;
      naam.hidden = false;
      var knop = docRij.querySelector("[data-doc-upload]");
      knop.className = "icon-btn";
      knop.setAttribute("aria-label", "Upload " + docSoort.label.toLowerCase() + " again");
      knop.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-refresh"/></svg>';
      docVenster.hidden = true;
      /* Elders hangt de tekenknop hiervan af. */
      document.dispatchEvent(new CustomEvent("upload-stand"));
      showToast("Document uploaded");
    });
  }

  /* ---- Adres opzoeken -----------------------------------------------------
     Een straat met huisnummer is genoeg: het postcoderegister kent de rest.
     Hier staat een handvol adressen in plaats van die koppeling, genoeg om te
     laten zien wat er hoort te gebeuren en wat er gebeurt als een adres niet
     gevonden wordt. */
  var ADRESSEN = {
    "lusthofstraat": { post: "3062 WB", plaats: "Rotterdam" },
    "tochtstraat": { post: "3036 SK", plaats: "Rotterdam" },
    "coolsingel": { post: "3011 AD", plaats: "Rotterdam" },
    "witte de withstraat": { post: "3012 BL", plaats: "Rotterdam" },
    "oude binnenweg": { post: "3012 CE", plaats: "Rotterdam" },
    "damrak": { post: "1012 LP", plaats: "Amsterdam" },
    "kalverstraat": { post: "1012 NX", plaats: "Amsterdam" },
    "prinsengracht": { post: "1015 DV", plaats: "Amsterdam" },
    "hoogstraat": { post: "2513 AR", plaats: "Den Haag" },
    "oudegracht": { post: "3511 AR", plaats: "Utrecht" }
  };

  /* "Lusthofstraat 27A" -> "lusthofstraat". Het huisnummer staat tegenwoordig
     in een eigen veld, maar wie het toch achter de straat typt krijgt
     hetzelfde resultaat. */
  function straatNaam(waarde) {
    return waarde.toLowerCase().replace(/\s*\d.*$/, "").trim();
  }

  document.addEventListener("input", function (e) {
    var veld = e.target.closest("[data-lookup]");
    if (!veld) return;

    var post = document.getElementById(veld.dataset.lookupZip);
    var plaats = document.getElementById(veld.dataset.lookupCity);
    var notitie = document.getElementById(veld.dataset.lookupNote);
    var naam = straatNaam(veld.value.trim());
    /* Bij twee letters valt er nog niets te zoeken; dan zwijgen we. */
    var af = naam.length > 2;
    var gevonden = af ? ADRESSEN[naam] : null;

    if (gevonden) {
      post.value = gevonden.post;
      plaats.value = gevonden.plaats;
    } else if (!naam) {
      post.value = "";
      plaats.value = "";
    }

    if (!notitie) return;
    if (gevonden) {
      notitie.textContent = "Postal code and city found.";
      notitie.hidden = false;
    } else if (af) {
      notitie.textContent = "We could not find this street. Fill in the postal code and city yourself.";
      notitie.hidden = false;
    } else {
      notitie.hidden = true;
    }
  });

  /* ---- Kleine vensters en losse bevestigingen -----------------------------
     Het midden van een venster krijgt een eigen vak, want alleen dat deel
     schuift -- de kop en de voet blijven staan. Dat vak zetten we hier neer
     in plaats van het in elk venster met de hand te schrijven: twintig keer
     met de hand is twintig kansen om het te vergeten, en een nieuw venster
     krijgt het vanzelf.

     Een knop met data-dialog opent het venster met dat id; alles met
     data-dialog-close erin doet het weer dicht. Het exportvenster regelt dat
     zelf, want dat zet de focus ook terug. */
  document.querySelectorAll(".dialog__card").forEach(function (kaart) {
    if (kaart.querySelector(":scope > .dialog__body")) return;
    var vak = document.createElement("div");
    vak.className = "dialog__body";
    var kop = kaart.querySelector(":scope > .dialog__head");
    var voet = kaart.querySelector(":scope > .dialog__foot");
    var nu = kop ? kop.nextSibling : kaart.firstChild;
    while (nu && nu !== voet) {
      var volgende = nu.nextSibling;
      vak.appendChild(nu);
      nu = volgende;
    }
    if (voet) kaart.insertBefore(vak, voet);
    else kaart.appendChild(vak);
  });

  document.addEventListener("click", function (e) {
    var opener = e.target.closest("[data-dialog]");
    if (opener) {
      var venster = document.getElementById(opener.dataset.dialog);
      if (venster) venster.hidden = false;
      return;
    }
    var sluit = e.target.closest("[data-dialog-close]");
    if (sluit) {
      var open = sluit.closest(".dialog");
      if (open && open.id !== "export-dialog") open.hidden = true;
    }
  });

  /* ---- Een QR-code tekenen ----------------------------------------------
     Twee plekken gebruiken dit: de tafels hieronder en de inlogcode van de
     bezorgersapp. Een QR-code is niet meer dan een link in beeldvorm, dus
     wat ze delen is het tekenen en het wegschrijven; waar de link heen
     wijst weet elk van beide zelf.

     Let op: het vierkant hieronder is een tekening van een QR-code, geen
     werkende. Een echte vraagt Reed-Solomon-correctie en maskering -- dat is
     een bibliotheek, geen paar regels, en zonder camera valt hier niet na te
     gaan of hij leest. Voor het ontwerp gaat het om het scherm eromheen; bij
     het echte bouwen komt er een encoder onder qrPad en verandert er verder
     niets aan. */
  var QR_HOST = "d2w1hd-rw.myopining.com";
  /* Geen 0 en O, geen 1 en l: die worden verkeerd overgetikt door de gast
     wiens camera het niet doet en die de link met de hand intikt. */
  var QR_TEKENS = "23456789abcdefghjkmnpqrstuvwxyz";

  var QR_VAKJES = 25;

  /* Hetzelfde patroon bij dezelfde code, zodat een herdruk er niet ineens
     anders uitziet dan de sticker die er al hangt. */
  function qrGetal(tekst, i) {
    var h = 2166136261, n;
    for (n = 0; n < tekst.length; n++) {
      h ^= tekst.charCodeAt(n);
      h = (h * 16777619) >>> 0;
    }
    h = (h ^ (i * 2654435761)) >>> 0;
    h ^= h >>> 15;
    h = (h * 2246822507) >>> 0;
    h ^= h >>> 13;
    return h >>> 0;
  }

  /* De drie hoekblokken die elke QR-code heeft, met hun witte rand. */
  function qrHoek(raster, ox, oy) {
    for (var y = -1; y <= 7; y++) {
      for (var x = -1; x <= 7; x++) {
        var gy = oy + y, gx = ox + x;
        if (gy < 0 || gx < 0 || gy >= QR_VAKJES || gx >= QR_VAKJES) continue;
        if (x < 0 || y < 0 || x > 6 || y > 6) { raster[gy][gx] = 0; continue; }
        var ring = x === 0 || x === 6 || y === 0 || y === 6;
        var kern = x >= 2 && x <= 4 && y >= 2 && y <= 4;
        raster[gy][gx] = ring || kern ? 1 : 0;
      }
    }
  }

  function qrPad(link) {
    var tekst = link, raster = [], x, y, d = "";
    for (y = 0; y < QR_VAKJES; y++) {
      raster[y] = [];
      for (x = 0; x < QR_VAKJES; x++) {
        raster[y][x] = qrGetal(tekst, y * QR_VAKJES + x) % 100 < 45 ? 1 : 0;
      }
    }
    qrHoek(raster, 0, 0);
    qrHoek(raster, QR_VAKJES - 7, 0);
    qrHoek(raster, 0, QR_VAKJES - 7);
    for (y = 0; y < QR_VAKJES; y++) {
      for (x = 0; x < QR_VAKJES; x++) {
        if (raster[y][x]) d += "M" + x + " " + y + "h1v1h-1z";
      }
    }
    return d;
  }

  /* Een QR-code hoort een rustige rand te houden, anders leest hij niet op
     een vol tafelkaartje; vandaar de marge in de viewBox. */
  var QR_ZIJDE = QR_VAKJES + 4;

  function qrVlak(link) {
    return '<rect x="-2" y="-2" width="' + QR_ZIJDE + '" height="' + QR_ZIJDE + '" fill="#ffffff"/>' +
      '<path d="' + qrPad(link) + '" fill="#1a1a1a"/>';
  }

  var QR_REGEL = String.fromCharCode(10);

  /* Als los bestand heeft het vierkant twee dingen extra nodig: xmlns,
     anders opent het nergens, en een maat in millimeters, want het gaat
     naar een ontwerp dat gedrukt wordt. 40 mm is ongeveer wat een code op
     een tafelkaartje groot is; schalen kan altijd nog, het blijft scherp. */
  function qrBestand(link, mm) {
    var maat = (mm || 40) + "mm";
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 ' + QR_ZIJDE +
      ' ' + QR_ZIJDE + '" width="' + maat + '" height="' + maat + '">' + QR_REGEL +
      '  <title>' + link + '</title>' + QR_REGEL +
      '  ' + qrVlak(link) + QR_REGEL + '</svg>' + QR_REGEL;
  }

  function qrBewaar(naam, inhoud, soort) {
    var blob = inhoud instanceof Blob ? inhoud : new Blob([inhoud], { type: soort });
    var adres = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = adres;
    a.download = naam;
    document.body.appendChild(a);
    a.click();
    a.remove();
    /* Pas opruimen als de browser het bestand heeft opgepakt. */
    setTimeout(function () { URL.revokeObjectURL(adres); }, 1000);
  }

  function qrVeilig(tekst) {
    return String(tekst).replace(/&/g, "&amp;").replace(/</g, "&lt;")
      .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  /* Een reeks van n tekens, voor een tafel of voor de zaak zelf. */
  function qrSleutel(n) {
    var uit = "";
    for (var i = 0; i < n; i++) {
      uit += QR_TEKENS.charAt(Math.floor(Math.random() * QR_TEKENS.length));
    }
    return uit;
  }

  /* ---- Tafels en hun QR-codes -------------------------------------------
     Een QR-code is niet meer dan een link in beeldvorm. Die link draagt de
     code van de tafel, en daaraan hangt de keuken straks de bestelling op.

     De code is met opzet een reeks tekens en niet het tafelnummer: bij /t/1,
     /t/2, /t/3 bestelt iemand vanaf de bank op tafel 7.

     Let op: het vierkant hieronder is een tekening van een QR-code, geen
     werkende. Een echte vraagt Reed-Solomon-correctie en maskering -- dat is
     een bibliotheek, geen paar regels, en zonder camera valt hier niet na te
     gaan of hij leest. Voor het ontwerp gaat het om het scherm eromheen; bij
     het echte bouwen komt er een encoder onder qrPad en verandert er verder
     niets aan. */
  var qrPaneel = document.getElementById("qr-panel");

  if (qrPaneel) {
    var qrRijen  = qrPaneel.querySelector("[data-qr-rijen]");
    var qrLeeg   = qrPaneel.querySelector("[data-qr-leeg]");
    var qrKnop   = document.getElementById("qr-download");
    var tafelVenster  = document.getElementById("tafel-dialog");
    var tafelNaam     = document.getElementById("tafel-naam");
    var tafelLink     = document.getElementById("tafel-link");
    var tafelNaamFout = document.getElementById("tafel-naam-fout");
    var tafelTitel    = document.getElementById("tafel-dialog-title");
    var tafelKnop     = document.getElementById("tafel-bewaar");

    var tafels = [
      { naam: "Table 1", code: "k4rt" },
      { naam: "Table 2", code: "9xmb" },
      { naam: "Table 3", code: "p2hq" },
      { naam: "Terrace 1", code: "vn7d" }
    ];

    var tafelBewerkt = null;
    var tafelCode = "";

    function qrLink(code) { return QR_HOST + "/t/" + code; }

    function qrBezet(code) {
      return tafels.some(function (t) { return t.code === code && t !== tafelBewerkt; });
    }

    function qrNieuweCode() {
      var code;
      do { code = qrSleutel(4); } while (qrBezet(code));
      return code;
    }

    /* ---- Een zip in elkaar zetten ---------------------------------------
       Zonder compressie: elk bestand gaat erin zoals het is. Dat scheelt een
       pakket van een paar honderd regels, en een handvol tekeningen is toch
       al klein. Verder is het gewoon wat de zip-afspraak voorschrijft: per
       bestand een kop, daarna een inhoudsopgave, en helemaal achteraan waar
       die opgave begint. */
    function zipBytes(tekst) {
      var uit = [], i, c;
      for (i = 0; i < tekst.length; i++) {
        c = tekst.charCodeAt(i);
        if (c < 128) uit.push(c);
        else if (c < 2048) uit.push(192 | (c >> 6), 128 | (c & 63));
        else uit.push(224 | (c >> 12), 128 | ((c >> 6) & 63), 128 | (c & 63));
      }
      return new Uint8Array(uit);
    }

    var ZIP_CRC = (function () {
      var tabel = [], n, k, c;
      for (n = 0; n < 256; n++) {
        c = n;
        for (k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
        tabel[n] = c >>> 0;
      }
      return tabel;
    })();

    function zipCrc(bytes) {
      var c = 0xFFFFFFFF, i;
      for (i = 0; i < bytes.length; i++) c = ZIP_CRC[(c ^ bytes[i]) & 255] ^ (c >>> 8);
      return (c ^ 0xFFFFFFFF) >>> 0;
    }

    function zipDelen(bestanden) {
      var stukken = [], centraal = [], offset = 0, totaal = 0;
      var paren = bestanden.map(function (b) {
        return { naam: zipBytes(b.naam), data: zipBytes(b.tekst) };
      });

      paren.forEach(function (p) {
        p.crc = zipCrc(p.data);
        var kop = new Uint8Array(30 + p.naam.length);
        var d = new DataView(kop.buffer);
        d.setUint32(0, 0x04034b50, true);
        d.setUint16(4, 20, true);
        d.setUint16(6, 0x0800, true);   /* naam in UTF-8 */
        d.setUint16(8, 0, true);        /* opgeslagen, niet ingepakt */
        d.setUint16(10, 0, true);
        d.setUint16(12, 0x21, true);    /* 1 januari 1980: een zip kent geen leeg */
        d.setUint32(14, p.crc, true);
        d.setUint32(18, p.data.length, true);
        d.setUint32(22, p.data.length, true);
        d.setUint16(26, p.naam.length, true);
        d.setUint16(28, 0, true);
        kop.set(p.naam, 30);
        p.offset = offset;
        offset += kop.length + p.data.length;
        stukken.push(kop, p.data);
      });

      paren.forEach(function (p) {
        var rij = new Uint8Array(46 + p.naam.length);
        var d = new DataView(rij.buffer);
        d.setUint32(0, 0x02014b50, true);
        d.setUint16(4, 20, true);
        d.setUint16(6, 20, true);
        d.setUint16(8, 0x0800, true);
        d.setUint16(10, 0, true);
        d.setUint16(12, 0, true);
        d.setUint16(14, 0x21, true);
        d.setUint32(16, p.crc, true);
        d.setUint32(20, p.data.length, true);
        d.setUint32(24, p.data.length, true);
        d.setUint16(28, p.naam.length, true);
        d.setUint32(42, p.offset, true);
        rij.set(p.naam, 46);
        centraal.push(rij);
        totaal += rij.length;
      });

      var eind = new Uint8Array(22);
      var de = new DataView(eind.buffer);
      de.setUint32(0, 0x06054b50, true);
      de.setUint16(8, paren.length, true);
      de.setUint16(10, paren.length, true);
      de.setUint32(12, totaal, true);
      de.setUint32(16, offset, true);
      return stukken.concat(centraal, [eind]);
    }

    /* De naam van de tafel plus zijn code: twee tafels mogen hetzelfde heten
       zonder dat hun bestanden elkaar overschrijven, en je ziet aan de naam
       welke code erin zit. */
    function qrBestandsnaam(tafel) {
      var kaal = tafel.naam.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      return (kaal || "table") + "-" + tafel.code + ".svg";
    }

    function qrTeken() {
      qrRijen.innerHTML = tafels.map(function (t) {
        var naam = qrVeilig(t.naam);
        return '<tr data-code="' + t.code + '">' +
          '<td><span class="cell__title">' + naam + '</span></td>' +
          '<td><span class="mono">' + qrVeilig(qrLink(t.code)) + '</span></td>' +
          '<td><span class="rowact">' +
            '<button class="icon-btn" type="button" data-tafel-kijk aria-label="See what guests at ' + naam + ' get">' +
              '<svg class="icon" aria-hidden="true"><use href="#i-eye"/></svg></button>' +
            '<button class="icon-btn" type="button" data-tafel-svg aria-label="Download the code for ' + naam + '">' +
              '<svg class="icon" aria-hidden="true"><use href="#i-download"/></svg></button>' +
          '</span></td></tr>';
      }).join("");
      qrLeeg.hidden = tafels.length > 0;
      qrPaneel.querySelector(".table-wrap").hidden = tafels.length === 0;
      qrKnop.disabled = tafels.length === 0;
    }

    function tafelOpen(tafel) {
      tafelBewerkt = tafel;
      tafelCode = tafel ? tafel.code : qrNieuweCode();
      tafelNaam.value = tafel ? tafel.naam : "";
      tafelNaamFout.hidden = true;
      tafelTitel.textContent = tafel ? "Edit table" : "Add table";
      tafelKnop.textContent = tafel ? "Save table" : "Add table";
      tafelLink.textContent = qrLink(tafelCode);
      /* Bij een nieuwe tafel bestaat er nog niets om te downloaden of weg te
         halen; die twee komen pas als de tafel er is. */
      tafelVenster.querySelectorAll("[data-tafel-bestaat]").forEach(function (el) {
        el.hidden = !tafel;
      });
      tafelVenster.hidden = false;
      tafelNaam.focus();
    }

    document.getElementById("tafel-nieuwe-code").addEventListener("click", function () {
      tafelCode = qrNieuweCode();
      tafelLink.textContent = qrLink(tafelCode);
    });

    document.getElementById("tafel-svg").addEventListener("click", function () {
      if (!tafelBewerkt) return;
      qrBewaar(qrBestandsnaam(tafelBewerkt),
        qrBestand(qrLink(tafelBewerkt.code)), "image/svg+xml");
    });

    /* Een code die al gedrukt is en op tafel ligt, gooi je niet weg met een
       losse klik. Vandaar de vraag, en vandaar dat hij zegt wat er met de
       sticker gebeurt die er al hangt. */
    document.getElementById("tafel-weg").addEventListener("click", function () {
      var tafel = tafelBewerkt;
      if (!tafel) return;
      vraag({
        titel: "Remove " + tafel.naam + "?",
        tekst: "The code stops working right away, so a guest who scans the sticker on this table can no longer order.",
        knop: "Remove table",
        actie: function () {
          tafels.splice(tafels.indexOf(tafel), 1);
          tafelBewerkt = null;
          tafelVenster.hidden = true;
          qrTeken();
          showToast("Table removed");
        }
      });
    });

    tafelKnop.addEventListener("click", function () {
      var naam = tafelNaam.value.trim();
      tafelNaamFout.hidden = !!naam;
      if (!naam) { tafelNaam.focus(); return; }
      var bewerkt = tafelBewerkt;
      if (bewerkt) {
        bewerkt.naam = naam;
        bewerkt.code = tafelCode;
      } else {
        tafels.push({ naam: naam, code: tafelCode });
      }
      tafelBewerkt = null;
      tafelVenster.hidden = true;
      qrTeken();
      showToast(bewerkt ? "Table updated" : "Table added");
    });

    qrKnop.addEventListener("click", function () {
      var delen = zipDelen(tafels.map(function (t) {
        return { naam: qrBestandsnaam(t), tekst: qrBestand(qrLink(t.code)) };
      }));
      qrBewaar("qr-codes.zip", new Blob(delen, { type: "application/zip" }));
      showToast(tafels.length + (tafels.length === 1 ? " code downloaded" : " codes downloaded"));
    });

    document.addEventListener("click", function (e) {
      if (e.target.closest("#qr-add")) { tafelOpen(null); return; }
      var rij = e.target.closest("[data-qr-rijen] tr");
      if (!rij) return;
      var tafel = tafels.filter(function (t) { return t.code === rij.dataset.code; })[0];
      if (!tafel) return;
      if (e.target.closest("[data-tafel-svg]")) {
        qrBewaar(qrBestandsnaam(tafel), qrBestand(qrLink(tafel.code)), "image/svg+xml");
        return;
      }
      /* Het oog opent wat de gast ziet na het scannen. Die pagina bestaat nog
         niet; zodra hij er is, wijst dit erheen. */
      if (e.target.closest("[data-tafel-kijk]")) return;
      tafelOpen(tafel);
    });

    qrTeken();
  }

  /* ---- De inlogcode van de bezorgersapp --------------------------------
     Een code aan de muur die iedereen binnenlaat is een wachtwoord dat aan
     de muur hangt: wie hem fotografeert is bezorger. Daarom wijst deze
     alleen de zaak aan. Wie je bent zeg je daarna met je eigen pincode, en
     dat is wat "om 17:02 ingeklokt" tot meer maakt dan een vermoeden. */
  var koerierVlakken = document.querySelectorAll("[data-koerier-vlak]");

  if (koerierVlakken.length) {
    var koerierCode = "m3qt8xzb";

    function koerierAdres() {
      return QR_HOST + "/app/" + koerierCode.slice(0, 4) + "-" + koerierCode.slice(4);
    }

    /* Dezelfde code staat bij de instellingen en in het venster waarmee je
       er een bezorger bij haalt: een scherm, twee deuren. */
    function koerierTeken() {
      var vierkant = '<svg viewBox="-2 -2 ' + QR_ZIJDE + ' ' + QR_ZIJDE +
        '" role="img" aria-label="Code that links a deliverer to this store">' +
        qrVlak(koerierAdres()) + "</svg>";
      koerierVlakken.forEach(function (el) { el.innerHTML = vierkant; });
      document.querySelectorAll("[data-koerier-link]").forEach(function (el) {
        el.textContent = koerierAdres();
      });
    }

    koerierTeken();

    document.getElementById("koerier-nieuw").addEventListener("click", function () {
      vraag({
        titel: "New sign-in code?",
        tekst: "The code you printed stops working, so the new one has to be up before the next shift. Whoever is signed in right now stays signed in.",
        knop: "New code",
        actie: function () {
          koerierCode = qrSleutel(8);
          koerierTeken();
          showToast("New sign-in code");
        }
      });
    });

    /* 60 mm in plaats van 40: deze hangt aan de muur en wordt van verder
       weg gescand dan een code op een tafelkaartje. */
    document.addEventListener("click", function (e) {
      if (!e.target.closest("[data-koerier-svg]")) return;
      qrBewaar("deliverer-sign-in.svg", qrBestand(koerierAdres(), 60), "image/svg+xml");
    });
  }

  /* Een knop met data-toast bevestigt zichzelf. Zo staat in de HTML wat er
     gebeurt, zonder voor elke knop een eigen regel JavaScript. */
  document.addEventListener("click", function (e) {
    var knop = e.target.closest("[data-toast]");
    if (knop) showToast(knop.dataset.toast);
  });

  /* ---- Eigen meldingen: ontvangers ---------------------------------------
     Toevoegen en bewerken gaan door hetzelfde venster; huidig is de rij die
     je bewerkt, of null bij een nieuwe. Weghalen vraagt eerst. Het werkt
     meteen, zonder savebar, net als de bezorggebieden. */
  var recipLijst = document.getElementById("recip-list");
  var recipVenster = document.getElementById("recip-dialog");

  if (recipLijst && recipVenster) {
    var recipVeld = document.getElementById("recip-email");
    var recipFout = document.getElementById("recip-email-error");
    var recipSoort = document.getElementById("recip-scope");
    var recipKnop = document.getElementById("recip-save");
    var recipKop = document.getElementById("recip-dialog-title");
    var recipNu = null;

    function openRecip(rij) {
      recipNu = rij;
      recipKop.textContent = rij ? "Edit recipient" : "Add recipient";
      recipKnop.textContent = rij ? "Save" : "Add";
      recipVeld.value = rij ? rij.querySelector("[data-recip-email]").textContent : "";
      recipSoort.value = rij ? rij.querySelector("[data-recip-scope]").dataset.recipScope : "all";
      recipFout.hidden = true;
      recipVeld.classList.remove("input--error");
      recipVenster.hidden = false;
      recipVeld.focus();
    }

    function vulRecip(rij, mail, soort) {
      rij.querySelector("[data-recip-email]").textContent = mail;
      var meta = rij.querySelector("[data-recip-scope]");
      meta.dataset.recipScope = soort;
      meta.textContent = recipSoort.querySelector('option[value="' + soort + '"]').textContent;
      rij.querySelector(".sort__btn").setAttribute("aria-label", "Actions for " + mail);
    }

    document.getElementById("recip-add").addEventListener("click", function () { openRecip(null); });

    recipKnop.addEventListener("click", function () {
      var mail = recipVeld.value.trim();
      var goed = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail);
      var dubbel = [].some.call(recipLijst.querySelectorAll("[data-recip-email]"), function (el) {
        return el.textContent.toLowerCase() === mail.toLowerCase() && el.closest(".recip") !== recipNu;
      });
      if (!goed || dubbel) {
        recipFout.querySelector("span").textContent = dubbel
          ? "This email is already a recipient."
          : "Enter an email like name@restaurantname.nl.";
        recipFout.hidden = false;
        recipVeld.classList.add("input--error");
        recipVeld.focus();
        return;
      }
      var rij = recipNu;
      if (!rij) {
        rij = recipLijst.querySelector(".recip") ? recipLijst.querySelector(".recip").cloneNode(true) : null;
        if (!rij) { rij = recipSjabloon.cloneNode(true); }
        recipLijst.appendChild(rij);
      }
      vulRecip(rij, mail, recipSoort.value);
      recipVenster.hidden = true;
      showToast(recipNu ? "Recipient updated" : "Recipient added");
      recipNu = null;
    });

    recipVeld.addEventListener("keydown", function (e) {
      if (e.key === "Enter") recipKnop.click();
    });
    recipVeld.addEventListener("input", function () {
      recipFout.hidden = true;
      recipVeld.classList.remove("input--error");
    });

    /* Een kopie van de eerste rij, voor als alle rijen weg zijn. */
    var recipSjabloon = recipLijst.querySelector(".recip").cloneNode(true);

    recipLijst.addEventListener("click", function (e) {
      var rij = e.target.closest(".recip");
      if (!rij) return;
      if (e.target.closest("[data-recip-edit]")) { openRecip(rij); return; }
      if (e.target.closest("[data-recip-del]")) {
        var mail = rij.querySelector("[data-recip-email]").textContent;
        vraag({
          titel: "Remove recipient?",
          tekst: mail + " will no longer get these emails.",
          knop: "Remove",
          actie: function () {
            rij.remove();
            /* Leeg is echt leeg, zodat :empty de regel eronder laat zien. */
            if (!recipLijst.querySelector(".recip")) recipLijst.textContent = "";
            showToast("Recipient removed");
          }
        });
      }
    });
  }

  /* ---- Domein verhuizen ---------------------------------------------------
     Eerst het venster met de vraag welk domein, dan de pagina met de stappen
     bij de huidige aanbieder. De prijs is een jaar verlenging tegen hetzelfde
     tarief als bij kopen. Continue gaat pas aan als het domein ontgrendeld is
     en de code erin staat. */
  var verhuisVenster = document.getElementById("transfer-dialog");

  if (verhuisVenster) {
    var verhuisVeld = document.getElementById("transfer-domain");
    var verhuisFout = document.getElementById("transfer-domain-error");
    var slot = document.getElementById("xfer-lock");
    var verhuisCode = document.getElementById("xfer-code");
    var verder = document.getElementById("xfer-go");
    var TARIEF = { nl: "9,00", com: "14,00", eu: "8,00" };

    function zetVerder() {
      verder.disabled = !(slot.dataset.open === "ja" && verhuisCode.value.trim());
    }

    /* Het venster begint elke keer leeg. */
    document.addEventListener("click", function (e) {
      if (!e.target.closest('[data-dialog="transfer-dialog"]')) return;
      verhuisVeld.value = "";
      verhuisFout.hidden = true;
      verhuisVeld.classList.remove("input--error");
      setTimeout(function () { verhuisVeld.focus(); }, 0);
    });

    document.getElementById("transfer-next").addEventListener("click", function () {
      /* Wie een adres plakt krijgt het domein eruit: geen https, geen www,
         geen pad erachter. */
      var naam = verhuisVeld.value.trim().toLowerCase()
        .replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "");
      if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(naam)) {
        verhuisFout.hidden = false;
        verhuisVeld.classList.add("input--error");
        verhuisVeld.focus();
        return;
      }

      var tld = naam.split(".").pop();
      document.getElementById("xfer-name").textContent = naam;
      document.getElementById("xfer-price").textContent = "€ " + (TARIEF[tld] || "14,00") + " / year";

      /* Een nieuw domein begint weer vergrendeld en zonder code. */
      slot.dataset.open = "nee";
      slot.className = "badge badge--pending";
      slot.textContent = "Locked";
      verhuisCode.value = "";
      zetVerder();

      verhuisVenster.hidden = true;
      openSetSub("domain-transfer", "Transfer domain");
    });

    verhuisVeld.addEventListener("input", function () {
      verhuisFout.hidden = true;
      verhuisVeld.classList.remove("input--error");
    });
    verhuisVeld.addEventListener("keydown", function (e) {
      if (e.key === "Enter") document.getElementById("transfer-next").click();
    });

    /* Opnieuw kijken of het slot eraf is. Echt is dit een opzoeking bij het
       register; hier gaat het slot bij de eerste keer open, zodat je ziet wat
       er daarna gebeurt. */
    document.getElementById("xfer-recheck").addEventListener("click", function () {
      slot.dataset.open = "ja";
      slot.className = "badge badge--active";
      slot.textContent = "Unlocked";
      zetVerder();
    });

    verhuisCode.addEventListener("input", zetVerder);

    verder.addEventListener("click", function () {
      var domein = document.getElementById("xfer-name").textContent;
      backFromSub();
      showToast("Transfer of " + domein + " started");
    });
  }

  /* ---- Bestaand domein koppelen -------------------------------------------
     Venster met de vraag welk domein, dan de pagina met de DNS-records die je
     bij je huidige aanbieder omzet. Het domein staat meteen in de lijst onder
     het primaire domein, met Needs setup: toegevoegd, maar nog niet bereikbaar. */
  var koppelVenster = document.getElementById("connect-dialog");

  if (koppelVenster) {
    var koppelVeld = document.getElementById("connect-domain");
    var koppelFout = document.getElementById("connect-domain-error");
    var koppelLijst = document.querySelector(".table--domains tbody");
    var koppelRij = null;
    var MAANDEN = ["January", "February", "March", "April", "May", "June",
                   "July", "August", "September", "October", "November", "December"];

    function zetStap(id, stand) {
      document.getElementById(id).className = "dstep " + stand;
    }

    /* Het venster begint elke keer leeg. */
    document.addEventListener("click", function (e) {
      if (!e.target.closest('[data-dialog="connect-dialog"]')) return;
      koppelVeld.value = "";
      koppelFout.hidden = true;
      koppelVeld.classList.remove("input--error");
      setTimeout(function () { koppelVeld.focus(); }, 0);
    });

    document.getElementById("connect-next").addEventListener("click", function () {
      var naam = koppelVeld.value.trim().toLowerCase()
        .replace(/^https?:\/\//, "").replace(/\/.*$/, "");
      if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(naam)) {
        koppelFout.hidden = false;
        koppelVeld.classList.add("input--error");
        koppelVeld.focus();
        return;
      }

      document.querySelectorAll("[data-connect-name]").forEach(function (el) { el.textContent = naam; });
      document.getElementById("connect-view").href = "https://" + naam;

      /* Elke koppeling begint bij de eerste stap. */
      zetStap("dstep-dns", "is-open");
      zetStap("dstep-prop", "is-waiting");
      zetStap("dstep-tls", "is-waiting");
      document.querySelector("#dstep-prop .dstep__meta").hidden = true;

      /* In de lijst direct onder het primaire domein, want daar verwijst hij
         naartoe. Opnieuw koppelen vervangt de vorige regel. */
      if (koppelRij) koppelRij.remove();
      koppelRij = document.createElement("tr");
      koppelRij.className = "dom-child";
      koppelRij.setAttribute("data-domain", "");
      koppelRij.innerHTML =
        '<td><span class="dom dom--sub"><svg class="icon dom__icon" aria-hidden="true"><use href="#i-redirect"/></svg><span class="dom__name"></span></span></td>' +
        '<td><span class="badge badge--muted">Needs setup</span></td><td></td>';
      koppelRij.querySelector(".dom__name").textContent = naam;
      koppelLijst.insertBefore(koppelRij, koppelLijst.rows[1] || null);

      var nu = new Date();
      koppelVenster.hidden = true;
      openSetSub("domain-connect", naam, "Added on " + nu.getDate() + " " + MAANDEN[nu.getMonth()] + " " + nu.getFullYear());
    });

    koppelVeld.addEventListener("input", function () {
      koppelFout.hidden = true;
      koppelVeld.classList.remove("input--error");
    });
    koppelVeld.addEventListener("keydown", function (e) {
      if (e.key === "Enter") document.getElementById("connect-next").click();
    });

    /* Jouw deel is klaar; de rest volgt vanzelf. De eerste stap klapt dicht,
       de tweede gaat draaien. */
    document.getElementById("connect-updated").addEventListener("click", function () {
      zetStap("dstep-dns", "is-done");
      zetStap("dstep-prop", "is-busy");
      document.querySelector("#dstep-prop .dstep__meta").hidden = false;
      showToast("We are checking your DNS records");
    });

    /* Een domein dat nog niet werkt kan geen primair domein zijn: bezoekers
       zouden op een lege pagina uitkomen. */
    document.getElementById("connect-primary").addEventListener("click", function () {
      showToast("Finish the setup before making this your primary domain");
    });

    document.getElementById("connect-remove").addEventListener("click", function () {
      var naam = document.getElementById("set-title").textContent;
      if (koppelRij) { koppelRij.remove(); koppelRij = null; }
      backFromSub();
      showToast(naam + " removed");
    });
  }

  document.getElementById("toast-close").addEventListener("click", hideToast);

  /* ========================================================================
     7. ZOEKPANEEL — opent zodra de zoekbalk focus krijgt
     ======================================================================== */
  var searchInput = document.getElementById("global-search");
  var searchPanel = document.getElementById("search-panel");
  var searchScrim = document.getElementById("search-scrim");

  var searchEl   = searchInput.closest(".search");
  var searchSlot = document.getElementById("search-slot");
  /* Waar het veld hoort te staan als het paneel dicht is. */
  var searchHome = { ouder: searchEl.parentNode, na: searchEl.nextElementSibling };

  function setSearch(open) {
    if (open) {
      /* Meten vóór de verhuizing: dan staat het veld nog op zijn plek in de
         header en levert dat de linkerrand, breedte en bovenrand van het
         paneel. */
      var vak = searchEl.getBoundingClientRect();
      if (window.matchMedia("(max-width: 900px)").matches) {
        /* Op een telefoon is het paneel de hele breedte en zit het veld erin,
           met ruimte eromheen; strak om het veld staat daar te benauwd. */
        searchPanel.style.left  = "12px";
        searchPanel.style.right = "12px";
        searchPanel.style.top   = "12px";
        searchPanel.style.width = "auto";
      } else {
        searchPanel.style.left  = vak.left + "px";
        searchPanel.style.right = "auto";
        searchPanel.style.top   = vak.top + "px";
        searchPanel.style.width = vak.width + "px";
      }

      /* Eerst de vlag, dan pas verplaatsen: het opnieuw focussen hieronder
         vuurt weer een focus-event af, en dat moet zien dat we al open zijn. */
      root.dataset.search = "open";
      searchPanel.hidden = false;
      searchScrim.hidden = false;
      searchSlot.appendChild(searchEl);
      /* Verplaatsen in de DOM haalt de focus weg, en daarmee op mobiel het
         toetsenbord. */
      searchInput.focus({ preventScroll: true });
      return;
    }
    searchHome.ouder.insertBefore(searchEl, searchHome.na);
    searchPanel.hidden = true;
    searchScrim.hidden = true;
    root.dataset.search = "closed";
  }

  /* Kantelen verplaatst de zoekbalk, maar op mobiel vuurt resize ook als het
     toetsenbord opkomt; dat verandert alleen de hoogte, dus daarop negeren. */
  var laatsteBreedte = window.innerWidth;
  window.addEventListener("resize", function () {
    if (window.innerWidth === laatsteBreedte) return;
    laatsteBreedte = window.innerWidth;
    if (root.dataset.search === "open") closeSearch();
  });

  function closeSearch() {
    if (root.dataset.search !== "open") return;
    setSearch(false);
    searchInput.blur();
  }

  searchInput.addEventListener("focus", function () {
    if (root.dataset.search !== "open") setSearch(true);
  });

  /* Niet op blur sluiten: een chip aantikken haalt de focus uit het veld en
     zou het paneel dan onder je handen wegklappen. De scrim en Escape zijn
     de uitgang. */
  searchScrim.addEventListener("click", closeSearch);

  searchPanel.addEventListener("click", function (e) {
    var chip = e.target.closest(".chip");
    if (!chip) return;
    var stondAan = chip.classList.contains("is-active");
    searchPanel.querySelectorAll(".chip").forEach(function (c) { c.classList.remove("is-active"); });
    if (!stondAan) chip.classList.add("is-active");
  });

  /* ---- Wat de zoekbalk vindt ---------------------------------------------
     Het paneel liet alleen chips en een lege staat zien. Nu zoekt hij echt:
     door de pagina's, de settingspagina's en wat er in de lijsten staat. De
     lijst wordt bij elke toetsaanslag opnieuw uit de pagina gelezen, zodat er
     nergens een tweede kopie van de gegevens hoeft te bestaan. */
  (function () {
    var resultaten = document.getElementById("search-results");
    var leeg = searchPanel.querySelector(".searchpanel__empty");
    if (!resultaten || !leeg) return;

    function uitTabel(view, kolom, soort, icoon, naarPagina) {
      var vak = document.querySelector('[data-view="' + view + '"]');
      if (!vak) return [];
      return [].map.call(vak.querySelectorAll("tbody tr"), function (rij) {
        var cel = rij.cells[kolom];
        if (!cel) return null;
        /* De eerste cel draagt soms een knop of een vinkje; alleen de tekst. */
        var naam = cel.textContent.trim().split("\n")[0].trim();
        if (!naam) return null;
        var bij = rij.cells[kolom + 1];
        return {
          soort: soort, icoon: icoon, naam: naam,
          meta: bij ? bij.textContent.trim() : "",
          doe: function () { naarPagina(); }
        };
      }).filter(Boolean);
    }

    function naar(pagina) {
      return function () {
        var item = sidebar.querySelector('.nav__item[data-page="' + pagina + '"]');
        if (item) item.click();
      };
    }

    function bouwIndex() {
      var uit = [];

      /* De pagina's uit het menu: de snelste manier om ergens te komen. */
      sidebar.querySelectorAll(".nav__item[data-page]").forEach(function (item) {
        uit.push({
          soort: "Pages", icoon: item.dataset.icon || "i-home",
          naam: item.dataset.title || item.textContent.trim(), meta: "",
          doe: function () { item.click(); }
        });
      });

      /* De settingspagina's zitten achter de overlay; die gaat dus eerst open. */
      setNav.querySelectorAll(".nav__item[data-set]").forEach(function (item) {
        uit.push({
          soort: "Settings", icoon: item.dataset.icon || "i-cog",
          naam: item.dataset.title || item.textContent.trim(), meta: "Settings",
          doe: function () {
            if (root.dataset.settings !== "open") btnSettings.click();
            item.click();
          }
        });
      });

      var menu = document.querySelector('[data-view="products"]');
      if (menu) {
        menu.querySelectorAll(".prod__name").forEach(function (naam) {
          var rij = naam.closest(".prod");
          var stand = rij ? rij.querySelector(".badge") : null;
          uit.push({
            soort: "Products", icoon: "i-menu-item",
            naam: naam.textContent.trim(),
            meta: stand ? stand.textContent.trim() : "",
            doe: naar("products")
          });
        });
      }

      uit = uit.concat(uitTabel("customers", 0, "Customers", "i-customers", naar("customers")));
      uit = uit.concat(uitTabel("deliverers", 0, "Deliverers", "i-deliverers", naar("deliverers")));
      uit = uit.concat(uitTabel("orders", 0, "Orders", "i-orders", naar("orders")));
      return uit;
    }

    /* Welke chip er aanstaat beperkt de soort; zonder chip zoekt hij overal. */
    function actieveSoort() {
      var chip = searchPanel.querySelector(".chip.is-active");
      return chip ? chip.textContent.trim() : null;
    }

    function toonResultaten() {
      var woord = searchInput.value.trim().toLowerCase();
      var soort = actieveSoort();
      resultaten.innerHTML = "";

      if (!woord) {
        leeg.hidden = false;
        resultaten.hidden = true;
        return;
      }

      var treffers = bouwIndex().filter(function (r) {
        if (soort && r.soort !== soort) return false;
        return r.naam.toLowerCase().indexOf(woord) >= 0;
      }).slice(0, 8);

      leeg.hidden = !!treffers.length;
      resultaten.hidden = !treffers.length;

      if (!treffers.length) {
        leeg.hidden = false;
        leeg.querySelector("p").textContent = "Nothing found for “" + searchInput.value.trim() + "”";
        return;
      }
      leeg.querySelector("p").textContent = "Find anything in Opining";

      treffers.forEach(function (r) {
        var li = document.createElement("li");
        var knop = document.createElement("button");
        knop.className = "sresult";
        knop.type = "button";
        knop.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#' + r.icoon + '"/></svg>' +
          '<span class="sresult__text"><span class="sresult__name"></span>' +
          '<span class="sresult__meta"></span></span>' +
          '<span class="sresult__soort"></span>';
        knop.querySelector(".sresult__name").textContent = r.naam;
        knop.querySelector(".sresult__meta").textContent = r.meta;
        knop.querySelector(".sresult__soort").textContent = r.soort;
        knop.addEventListener("click", function () {
          closeSearch();
          searchInput.value = "";
          toonResultaten();
          r.doe();
        });
        li.appendChild(knop);
        resultaten.appendChild(li);
      });
    }

    searchInput.addEventListener("input", toonResultaten);
    /* Een chip aanzetten of uitzetten verandert waar je in zoekt. */
    searchPanel.addEventListener("click", function (e) {
      if (e.target.closest(".chip")) toonResultaten();
    });
    /* Enter opent de bovenste treffer: dan hoef je niet te mikken. */
    searchInput.addEventListener("keydown", function (e) {
      if (e.key !== "Enter") return;
      var eerste = resultaten.querySelector(".sresult");
      if (eerste) { e.preventDefault(); eerste.click(); }
    });
  })();

  /* ========================================================================
     8. PAGINERING — <table data-page="5">
     De rijen staan gewoon in de HTML; hier gaat alles buiten de huidige
     pagina uit. De voet hoort bij het paneel, niet bij de tabel, dus die
     wordt ernaast gezocht. Past alles op één pagina, dan blijft hij weg:
     bladeren zonder tweede pagina is alleen maar ruis.

     Het filter uit §2 markeert weggefilterde rijen met data-filtered; die
     tellen hier niet mee. Daarom hangt de hertekenfunctie aan de tabel, zodat
     §2 hem kan aanroepen zodra de selectie verandert.
     ======================================================================== */
  document.querySelectorAll("table[data-page]").forEach(function (table) {
    var size = parseInt(table.dataset.page, 10);
    var body = table.tBodies[0];
    if (!size || !body) return;

    var alle = Array.prototype.slice.call(body.rows);
    var panel = table.closest(".panel") || table.parentNode;
    var foot = panel.querySelector(".pager");
    if (!foot) return;

    var prev = foot.querySelectorAll(".pager__btn")[0];
    var next = foot.querySelectorAll(".pager__btn")[1];
    var count = foot.querySelector(".pager__count");
    var page = 0;

    function overgebleven() {
      return alle.filter(function (r) { return !r.dataset.filtered; });
    }
    function laatste() {
      return Math.max(0, Math.ceil(overgebleven().length / size) - 1);
    }

    function render() {
      var rows = overgebleven();
      var eind = laatste();
      /* Filteren kan de huidige pagina wegnemen; dan schuif je terug. */
      if (page > eind) page = eind;
      var from = page * size;
      var to = Math.min(from + size, rows.length);

      alle.forEach(function (row) { row.hidden = true; });
      rows.slice(from, to).forEach(function (row) { row.hidden = false; });

      foot.hidden = rows.length <= size;
      if (prev) prev.disabled = page === 0;
      if (next) next.disabled = page === eind;
      if (count) count.innerHTML = "<b>" + (from + 1) + "&ndash;" + to + "</b> of " + rows.length;
    }

    if (prev) prev.addEventListener("click", function () {
      if (page > 0) { page--; render(); }
    });
    if (next) next.addEventListener("click", function () {
      if (page < laatste()) { page++; render(); }
    });

    /* §2 roept dit aan na elke wijziging in het filter. */
    table.herpagineer = render;
    render();
  });

  /* ========================================================================
     9. TABSTREEP — laat zien dat er meer tabs zijn dan er passen
     De rij tabs is een scroller zonder systeem-scrollbalk (die verschijnt op
     iOS niet en is op desktop te grof). In plaats daarvan komt er een streepje
     onder de rij, met een duim die meebeweegt. Het vakje eromheen wordt hier
     gebouwd, zodat de HTML gewoon een <div class="tabs"> blijft.
     ======================================================================== */
  /* Een strook van twee knoppen in een kaart schuift nooit; die krijgt dus
     geen indicator en ook geen vak eromheen, anders staat de kaart ineens
     met een vreemde afstand naar het veld eronder. */
  document.querySelectorAll(".tabs:not(.seg)").forEach(function (tabs) {
    var vak = document.createElement("div");
    vak.className = "tabsbox";
    tabs.parentNode.insertBefore(vak, tabs);
    vak.appendChild(tabs);

    var baan = document.createElement("div");
    baan.className = "tabscroll";
    baan.setAttribute("aria-hidden", "true");
    var duim = document.createElement("span");
    duim.className = "tabscroll__thumb";
    baan.appendChild(duim);
    vak.appendChild(baan);

    function teken() {
      var zichtbaar = tabs.clientWidth;
      var totaal = tabs.scrollWidth;
      /* Past alles, dan valt er niets te wijzen. */
      baan.hidden = !zichtbaar || totaal <= zichtbaar + 1;
      if (baan.hidden) return;
      duim.style.width = (zichtbaar / totaal * 100) + "%";
      duim.style.transform = "translateX(" + (tabs.scrollLeft * zichtbaar / totaal) + "px)";
    }

    /* De streep hoort bij het schuiven zelf: hij komt op bij de eerste
       beweging en vervaagt kort nadat je loslaat. */
    var vervaag;
    function toon() {
      vak.classList.add("is-scrolling");
      clearTimeout(vervaag);
      vervaag = setTimeout(function () { vak.classList.remove("is-scrolling"); }, 700);
    }

    tabs.addEventListener("scroll", function () { teken(); toon(); });
    /* Vangt ook het moment waarop de pagina zichtbaar wordt: dan pas heeft de
       rij een breedte. */
    if (window.ResizeObserver) new ResizeObserver(teken).observe(tabs);
    window.addEventListener("resize", teken);
    teken();
  });

  /* ========================================================================
     10. POSTCODEPOP — de volledige reeks achter de teller
     Een zone kan tientallen postcodes beslaan; in de rij staat er één met een
     teller. Klikken op die teller toont de rest in een zwevend vakje. Dat
     vakje hangt aan de body en niet in de cel, want het scrollvak van de
     tabel zou het afknippen.
     ======================================================================== */
  var pop = null;
  var popKnop = null;

  function sluitPop() {
    if (!pop) return;
    pop.remove();
    pop = null;
    if (popKnop) popKnop.setAttribute("aria-expanded", "false");
    popKnop = null;
  }

  function openPop(knop) {
    sluitPop();
    pop = document.createElement("div");
    pop.className = "codepop";
    pop.setAttribute("role", "dialog");
    /* Dezelfde teller draagt postcodes, adressen of een notitie; het woord
       staat erbij. */
    var woord = knop.dataset.notepop ? "customer note"
      : knop.dataset.used ? (knop.dataset.popTitle || "products").toLowerCase()
      : (knop.dataset.codesNoun || "postal codes");
    pop.setAttribute("aria-label", woord.charAt(0).toUpperCase() + woord.slice(1));
    if (knop.dataset.notepop) {
      /* Een notitie is een zin om te lezen, geen reeks: kop erboven, tekst
         eronder. */
      pop.className = "codepop codepop--tekst";
      var notekop = document.createElement("p");
      notekop.className = "codepop__head";
      notekop.textContent = "Customer note";
      var regel = document.createElement("p");
      regel.className = "codepop__tekst";
      regel.textContent = knop.dataset.notepop;
      pop.appendChild(notekop);
      pop.appendChild(regel);
    } else if (knop.dataset.used) {
      /* Welke gerechten een keuzegroep gebruiken: een regel per gerecht, met
         hetzelfde teken als in de zijbalk bij de menukaart. */
      pop.className = "codepop codepop--lijst";
      var usekop = document.createElement("p");
      usekop.className = "codepop__head";
      usekop.textContent = knop.dataset.popTitle || "Used by";
      var useteken = knop.dataset.popIcon || "i-menu-item";
      pop.appendChild(usekop);
      knop.dataset.used.split(";").forEach(function (naam) {
        var regel = document.createElement("span");
        regel.className = "codepop__regel";
        regel.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#' + useteken + '"/></svg><span></span>';
        regel.querySelector("span").textContent = naam.trim();
        pop.appendChild(regel);
      });
    } else if (knop.dataset.addr) {
      /* Hele adressen lezen als regels, niet als chips: een speld ervoor, de
         straat en de postcode erachter, en een kop die zegt wat je ziet. */
      pop.className = "codepop codepop--lijst";
      var kop = document.createElement("p");
      kop.className = "codepop__head";
      kop.textContent = "All addresses";
      pop.appendChild(kop);
      knop.dataset.addr.split(";").forEach(function (deel) {
        var stuk = deel.split("|");
        var regel = document.createElement("span");
        regel.className = "codepop__regel";
        regel.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-pin"/></svg><span></span>';
        regel.querySelector("span").textContent = stuk[0].trim() + (stuk[1] ? ", " + stuk[1].trim() : "");
        pop.appendChild(regel);
      });
    } else {
      knop.dataset.codes.split(",").forEach(function (code) {
        var chip = document.createElement("span");
        chip.textContent = code.trim();
        pop.appendChild(chip);
      });
    }
    document.body.appendChild(pop);

    /* Onder de knop, en tegen de schermrand aan geschoven als het niet past. */
    var r = knop.getBoundingClientRect();
    var b = pop.getBoundingClientRect();
    var links = Math.min(Math.max(8, r.left), innerWidth - b.width - 8);
    var boven = r.bottom + 8;
    if (boven + b.height > innerHeight - 8) boven = Math.max(8, r.top - b.height - 8);
    pop.style.left = links + "px";
    pop.style.top = boven + "px";

    popKnop = knop;
    knop.setAttribute("aria-expanded", "true");
  }

  document.addEventListener("click", function (e) {
    var knop = e.target.closest("[data-codes], [data-notepop], [data-used]");
    if (knop) {
      if (knop === popKnop) { sluitPop(); return; }
      openPop(knop);
      return;
    }
    if (pop && !e.target.closest(".codepop")) sluitPop();
  });
  /* Meescrollen zou hem naast de knop laten zweven; dan liever weg. */
  window.addEventListener("resize", sluitPop);
  document.addEventListener("scroll", sluitPop, true);

  /* ---- Regels aankruisen -------------------------------------------------
     Het vakje in de kop draagt een streepje zodra er iets aanstaat, hoeveel
     dat er ook zijn: klikken maakt de keuze dan leeg, en dat is wat een
     streepje belooft. Staat er niets aan, dan zet het alles aan. */
  function zetKopVakje(tabel) {
    var kop = tabel.querySelector("[data-pick-all]");
    if (!kop) return;
    var aan = tabel.querySelectorAll("[data-pick]:checked").length;
    kop.checked = false;
    kop.indeterminate = aan > 0;
    zetKiesbalk(tabel);
  }

  /* Zolang er regels aanstaan gaat de kop over wat je met die regels doet;
     de kolomnamen wachten zolang. */
  function zetKiesbalk(tabel) {
    var balk = tabel.querySelector(".pickbar");
    if (!balk) return;
    var aan = tabel.querySelectorAll("[data-pick]:checked").length;
    balk.hidden = aan === 0;
    tabel.querySelectorAll("[data-pick-hide]").forEach(function (cel) { cel.hidden = aan > 0; });
    var teller = balk.querySelector("[data-pick-count]");
    if (teller) teller.textContent = aan + " selected";
  }

  document.addEventListener("change", function (e) {
    var kop = e.target.closest("[data-pick-all]");
    if (kop) {
      var tabel = kop.closest("table");
      var vakjes = [].slice.call(tabel.querySelectorAll("[data-pick]"));
      /* Stond er iets aan, dan maakt deze klik de keuze leeg. */
      var naar = !vakjes.some(function (v) { return v.checked; });
      vakjes.forEach(function (v) { v.checked = naar; });
      zetKopVakje(tabel);
      return;
    }
    var een = e.target.closest("[data-pick]");
    if (een) zetKopVakje(een.closest("table"));
  });

  /* ---- Wat je met de gekozen regels doet ---------------------------------
     Op de klanten die aanstaan: hun adressen kopieren om er een bericht aan
     te sturen. */
  function naarKlembord(tekst) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(tekst)["catch"](function () { klembordOud(tekst); });
      return;
    }
    klembordOud(tekst);
  }

  /* Zonder veilige verbinding bestaat het klembord van de browser niet; dan
     doet een onzichtbaar veld hetzelfde werk. */
  function klembordOud(tekst) {
    var veld = document.createElement("textarea");
    veld.value = tekst;
    veld.setAttribute("readonly", "");
    veld.style.cssText = "position:fixed;top:-100px;opacity:0";
    document.body.appendChild(veld);
    veld.select();
    try { document.execCommand("copy"); } catch (e) {}
    veld.remove();
  }

  document.addEventListener("click", function (e) {
    var kopieer = e.target.closest("[data-pick-copy]");
    if (!kopieer) return;
    var tabel = kopieer.closest("table");
    var rijen = [].slice.call(tabel.querySelectorAll("[data-pick]:checked")).map(function (v) {
      return v.closest("tr");
    });
    if (!rijen.length) return;

    var mails = rijen.map(function (r) { return r.dataset.mail; }).filter(Boolean);
    naarKlembord(mails.join(", "));
    showToast(mails.length + (mails.length === 1 ? " email address copied" : " email addresses copied"));
    /* De handeling is gedaan; dan hoort de keuze niet te blijven staan. */
    tabel.querySelectorAll("[data-pick]").forEach(function (v) { v.checked = false; });
    zetKopVakje(tabel);
  });

  /* ========================================================================
     11. SYSTEEMKIEZER — op een telefoon kiest de telefoon
     Een eigen uitklapmenu is op een klein scherm slechter dan de kiezer die
     het toestel zelf toont: die is groter, schuift van onderen in en werkt
     zoals de gebruiker gewend is. Daarom ligt er een echt <select>
     onzichtbaar over de knop. De knop blijft eruitzien zoals hij hoort; de
     tik komt op het <select> terecht. Alleen onder 900px, zie styles.css.
     ======================================================================== */

  /* Statusfilter (orders, archief, klanten). De opties komen uit het menu dat
     er al staat, zodat er niets dubbel onderhouden hoeft te worden. */
  document.querySelectorAll(".sfilter").forEach(function (sf) {
    var items = sf.querySelectorAll(".sfilter__item");
    var knop = sf.querySelector(".sfilter__btn");
    if (!items.length || !knop) return;

    var sel = document.createElement("select");
    sel.className = "sfilter__native";
    sel.setAttribute("aria-label", knop.getAttribute("aria-label") || "Filter this list");
    items.forEach(function (item, i) {
      var opt = document.createElement("option");
      opt.value = String(i);
      opt.textContent = item.textContent.trim();
      if (item.classList.contains("is-selected")) opt.selected = true;
      sel.appendChild(opt);
    });
    sf.appendChild(sel);

    /* De keuze loopt via het bestaande menu-item, zodat label, vinkje en de
       zoekstand precies hetzelfde bijwerken als op desktop. */
    sel.addEventListener("change", function () { items[Number(sel.value)].click(); });
    sf.addEventListener("click", function (e) {
      var item = e.target.closest(".sfilter__item");
      if (item) sel.value = String([].indexOf.call(items, item));
    });
  });

  /* Postcodes achter de teller: dezelfde kiezer, maar er valt niets te
     kiezen. De lijst springt terug naar de kop zodra je iets aantikt. */
  function voorzieCodes(knop) {
    /* Een gebied dat net is bijgewerkt krijgt een nieuwe teller; die mag niet
       een tweede keer worden ingepakt. */
    if (knop.closest(".codes__wrap")) return;
    var codes = knop.dataset.codes.split(",").map(function (c) { return c.trim(); });

    var vak = document.createElement("span");
    vak.className = "codes__wrap";
    knop.parentNode.insertBefore(vak, knop);
    vak.appendChild(knop);

    var sel = document.createElement("select");
    sel.className = "codes__native";
    sel.setAttribute("aria-label", knop.getAttribute("aria-label") || "Postal codes");
    var kop = document.createElement("option");
    kop.textContent = codes.length + " " + (knop.dataset.codesNoun || "postal codes");
    sel.appendChild(kop);
    codes.forEach(function (code) {
      var opt = document.createElement("option");
      opt.textContent = code;
      sel.appendChild(opt);
    });
    sel.addEventListener("change", function () { sel.selectedIndex = 0; });
    vak.appendChild(sel);
  }
  document.querySelectorAll("[data-codes]").forEach(voorzieCodes);

  /* De naam van een gebied is zijn eerste postcode. In de cel staat meer dan
     dat — een teller, en de lijst die daarbij hoort — dus lezen we hem van de
     plek waar hij als gegeven staat. */
  function zoneNaamVan(rij) {
    var cel = rij.cells[1];
    var teller = cel.querySelector("[data-codes]");
    if (teller) return teller.dataset.codes.split(",")[0].trim();
    var codes = cel.querySelector(".codes");
    return (codes ? codes.textContent : cel.textContent).trim();
  }

  /* ========================================================================
     11. EEN BEZORGGEBIED — het venster achter Add zone en Edit
     Postcodes staan los van elkaar, want je haalt er zelden een hele reeks
     tegelijk uit. De bedragen staan in het venster met een komma, zoals je ze
     intikt; in de lijst staan ze zoals de lijst de rest ook toont.
     ======================================================================== */
  (function () {
    var venster = document.getElementById("zone-dialog");
    if (!venster) return;

    var titel = document.getElementById("zone-dialog-title");
    var vak = document.getElementById("zone-codes");
    var veld = document.getElementById("zone-code");
    var fout = document.getElementById("zone-code-error");
    var foutTekst = fout.querySelector("span");
    var minimum = document.getElementById("zone-min");
    var tarief = document.getElementById("zone-fee");
    var gratis = document.getElementById("zone-fee-free");
    var vanafKnop = document.getElementById("zone-from-toggle");
    var vanafVak = document.getElementById("zone-from-field");
    var vanafFout = document.getElementById("zone-from-error");
    var vanaf = document.getElementById("zone-from");
    var bewaar = document.getElementById("zone-save");
    var huidig = null;   /* de rij die je bewerkt, of niets bij een nieuwe */

    /* ---- Bedragen heen en weer -------------------------------------------- */
    function naarGetal(tekst) {
      var n = parseFloat(String(tekst).replace(/[^\d,.-]/g, "").replace(",", "."));
      return isNaN(n) ? 0 : n;
    }
    function alsVeld(n) { return n.toFixed(2).replace(".", ","); }
    function alsLijst(n) { return "€ " + n.toFixed(2); }

    function zegFout(tekst) {
      fout.hidden = !tekst;
      if (tekst) foutTekst.textContent = tekst;
    }

    /* ---- De codes in het vak ---------------------------------------------- */
    function codes() {
      return [].map.call(vak.querySelectorAll(".token__code"), function (t) { return t.textContent; });
    }

    /* Elke code die al aan een ander gebied hangt. Het gebied dat je nu
       bewerkt telt niet mee: zijn eigen codes zijn niet bezet. */
    function bezet() {
      var uit = [];
      document.querySelectorAll('[data-set-view="zones"] tbody tr').forEach(function (rij) {
        if (rij === huidig) return;
        var cel = rij.cells[1];
        var alle = cel.querySelector("[data-codes]");
        var lijst = alle ? alle.dataset.codes.split(",") : [cel.textContent];
        lijst.forEach(function (c) { uit.push(c.trim()); });
      });
      return uit;
    }

    function zetCode(code) {
      if (!/^\d{4}$/.test(code) || codes().indexOf(code) >= 0) return false;
      var token = document.createElement("span");
      /* Een code die elders al bezorgd wordt mag je zien staan, maar hij
         houdt het opslaan tegen tot je hem weghaalt. */
      token.className = bezet().indexOf(code) >= 0 ? "token token--bezet" : "token";
      token.innerHTML = '<span class="token__code"></span>' +
        '<button class="token__x" type="button" aria-label="Remove postal code ' + code + '">' +
        '<svg class="icon" aria-hidden="true"><use href="#i-close"/></svg></button>';
      token.querySelector(".token__code").textContent = code;
      vak.insertBefore(token, veld);
      return true;
    }

    /* Wat er in het veld staat kan een hele reeks zijn. Alles wat geen vier
       cijfers is blijft staan, zodat je ziet wat er niet klopte. */
    function neemOver() {
      var rest = [];
      veld.value.split(/[,;\s]+/).forEach(function (deel) {
        if (!deel) return;
        if (!zetCode(deel) && !/^\d{4}$/.test(deel)) rest.push(deel);
      });
      veld.value = rest.join(", ");
      zegFout(rest.length ? "A postal code is four digits." : "");
      meldBezet();
    }

    /* Een code die elders in gebruik is weegt zwaarder dan een tikfout: hij
       blokkeert het opslaan, dus die melding gaat voor. */
    function meldBezet() {
      var dubbel = [].map.call(vak.querySelectorAll(".token--bezet .token__code"),
        function (t) { return t.textContent; });
      if (dubbel.length) {
        zegFout(dubbel.join(", ") + (dubbel.length === 1 ? " already belongs" : " already belong")
          + " to another zone.");
      }
      bewaar.disabled = dubbel.length > 0;
    }

    /* ---- Het venster vullen ----------------------------------------------- */
    function leesRij(rij) {
      var cel = rij.cells[1];
      var teller = cel.querySelector("[data-codes]");
      var lijst = teller
        ? teller.dataset.codes.split(",").map(function (c) { return c.trim(); })
        : [cel.textContent.trim()];

      var min = rij.cells[2].textContent.trim();
      var merk = rij.cells[3].querySelector(".badge");
      var vanafTekst = rij.cells[3].querySelector(".fee__from");
      return {
        codes: lijst,
        minimum: /no minimum/i.test(min) ? 0 : naarGetal(min),
        tarief: /free/i.test(merk ? merk.textContent : "") ? 0 : naarGetal(merk.textContent),
        vanaf: vanafTekst ? naarGetal(vanafTekst.textContent) : null
      };
    }

    function zetVanaf(aan) {
      vanafVak.hidden = !aan;
      vanafKnop.textContent = aan ? "Remove free-from price" : "Add free-from price";
      vanafKnop.setAttribute("aria-expanded", String(aan));
    }

    /* Nul is gratis; het plaatje in het veld zegt dat, zodat je het niet uit
       het bedrag hoeft op te maken. Gratis vanaf een bedrag zegt dan niets
       meer, dus een veld dat openstond gaat dicht in plaats van een bedrag te
       bewaren dat nergens op slaat. De keuze zelf blijft een gewone link: dat
       hij nu niet kan hoor je pas als je hem probeert. */
    function zetGratis() {
      var nul = naarGetal(tarief.value) === 0;
      gratis.hidden = !nul;
      if (nul) { zetVanaf(false); vanaf.value = ""; }
      else vanafFout.hidden = true;
    }

    function vul(gegevens) {
      vak.querySelectorAll(".token").forEach(function (t) { t.remove(); });
      gegevens.codes.forEach(zetCode);
      veld.value = "";
      zegFout("");
      meldBezet();
      minimum.value = alsVeld(gegevens.minimum);
      tarief.value = alsVeld(gegevens.tarief);
      vanafFout.hidden = true;
      zetVanaf(gegevens.vanaf !== null);
      vanaf.value = gegevens.vanaf === null ? "" : alsVeld(gegevens.vanaf);
      zetGratis();
    }

    function openVenster(rij) {
      huidig = rij || null;
      titel.textContent = rij ? "Edit zone" : "Add zone";
      vul(rij ? leesRij(rij) : { codes: [], minimum: 0, tarief: 0, vanaf: null });
      venster.hidden = false;
      veld.focus();
    }

    /* ---- Opslaan ---------------------------------------------------------- */
    /* De cel met postcodes: de eerste staat er voluit, de rest achter een
       teller die de volledige reeks opent. */
    function vulCodeCel(cel, lijst) {
      cel.textContent = "";
      var span = document.createElement("span");
      span.className = "codes";
      span.textContent = lijst[0];
      if (lijst.length > 1) {
        var knop = document.createElement("button");
        knop.className = "codes__more";
        knop.type = "button";
        knop.setAttribute("aria-expanded", "false");
        knop.setAttribute("aria-label", "Show all " + lijst.length + " postal codes");
        knop.dataset.codes = lijst.join(", ");
        knop.textContent = "+" + (lijst.length - 1);
        span.appendChild(knop);
      }
      cel.appendChild(span);
      if (lijst.length > 1) voorzieCodes(span.querySelector("[data-codes]"));
    }

    function vulTariefCel(cel, gegevens) {
      cel.textContent = "";
      var vakje = document.createElement("span");
      vakje.className = "fee";
      var merk = document.createElement("span");
      merk.className = "badge badge--muted";
      merk.textContent = gegevens.tarief === 0 ? "Free" : alsLijst(gegevens.tarief);
      vakje.appendChild(merk);
      /* Gratis vanaf een bedrag zegt niets bij een gebied dat al gratis is. */
      if (gegevens.vanaf !== null && gegevens.tarief !== 0) {
        var van = document.createElement("span");
        van.className = "fee__from";
        van.textContent = "Free from " + alsLijst(gegevens.vanaf);
        vakje.appendChild(van);
      }
      cel.appendChild(vakje);
    }

    /* Een nieuwe regel krijgt dezelfde onderdelen als de regels die er al
       staan, menu inbegrepen. */
    function nieuweRij() {
      var rij = document.createElement("tr");
      rij.innerHTML =
        '<td><label class="switch"><input type="checkbox" checked /><span class="switch__track" aria-hidden="true"></span><span class="sr-only">Zone active</span></label></td>' +
        '<td></td><td></td><td></td>' +
        '<td><span class="rowact"><span class="sort">' +
          '<button class="icon-btn sort__btn" type="button" aria-haspopup="true" aria-expanded="false" aria-label="Actions for zone">' +
            '<svg class="icon" aria-hidden="true"><use href="#i-dots"/></svg></button>' +
          '<div class="sort__menu sort__menu--kort" role="menu" hidden>' +
            '<button class="sort__item" type="button" role="menuitem" data-zone-edit>' +
              '<svg class="icon" aria-hidden="true"><use href="#i-edit"/></svg>Edit</button>' +
            '<button class="sort__item sort__item--danger" type="button" role="menuitem" data-zone-del>' +
              '<svg class="icon" aria-hidden="true"><use href="#i-trash"/></svg>Delete</button>' +
          '</div></span></span></td>';
      return rij;
    }

    bewaar.addEventListener("click", function () {
      neemOver();
      var lijst = codes();
      if (!lijst.length) { zegFout("Enter at least one postal code."); veld.focus(); return; }
      if (!fout.hidden) { veld.focus(); return; }

      var gegevens = {
        codes: lijst,
        minimum: naarGetal(minimum.value),
        tarief: naarGetal(tarief.value),
        vanaf: vanafVak.hidden ? null : naarGetal(vanaf.value)
      };

      var rij = huidig;
      if (!rij) {
        var lichaam = document.querySelector('[data-set-view="zones"] tbody');
        if (!lichaam) return;
        rij = nieuweRij();
        lichaam.appendChild(rij);
      }

      vulCodeCel(rij.cells[1], gegevens.codes);
      rij.cells[2].textContent = gegevens.minimum === 0
        ? "No minimum"
        : alsLijst(gegevens.minimum) + " minimum order";
      vulTariefCel(rij.cells[3], gegevens);

      var naam = gegevens.codes[0];
      rij.querySelector(".sort__btn").setAttribute("aria-label", "Actions for zone " + naam);
      var stand = rij.querySelector(".switch .sr-only");
      if (stand) stand.textContent = "Zone " + naam + " active";

      venster.hidden = true;
      showToast("Zone " + naam + (huidig ? " updated" : " added"));
      huidig = null;
    });

    /* ---- Bediening -------------------------------------------------------- */
    veld.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === "," || e.key === ";") { e.preventDefault(); neemOver(); return; }
      /* Backspace in een leeg veld haalt de laatste code weg, zoals bij de
         geadresseerden van een mail. */
      if (e.key === "Backspace" && !veld.value) {
        var staand = vak.querySelectorAll(".token");
        if (staand.length) staand[staand.length - 1].remove();
      }
    });
    veld.addEventListener("blur", neemOver);
    /* Plakken levert vaak een hele reeks tegelijk. */
    veld.addEventListener("input", function () {
      if (/[,;\s]/.test(veld.value)) neemOver();
      else zegFout("");
    });

    vak.addEventListener("click", function (e) {
      var x = e.target.closest(".token__x");
      if (x) {
        x.closest(".token").remove();
        zegFout("");
        meldBezet();
        return;
      }
      if (e.target === vak) veld.focus();
    });

    tarief.addEventListener("input", zetGratis);
    vanafKnop.addEventListener("click", function () {
      if (naarGetal(tarief.value) === 0) { vanafFout.hidden = false; return; }
      vanafFout.hidden = true;
      var aan = vanafVak.hidden;
      zetVanaf(aan);
      if (aan) vanaf.focus();
      else vanaf.value = "";
    });

    document.addEventListener("click", function (e) {
      if (e.target.closest("#zone-add")) { openVenster(null); return; }
      var bewerk = e.target.closest("[data-zone-edit]");
      if (bewerk) openVenster(bewerk.closest("tr"));
    });
  })();

  /* De bovenste betaalwijze is de primaire; "Make primary" zegt daar niets.
     Het betaalprofiel zet dit bij elke wijziging opnieuw; een vak dat niet
     verandert heeft genoeg aan deze ene ronde. */
  document.querySelectorAll(".paybox").forEach(function (vak) {
    var eerste = vak.querySelector(".payrow [data-pm-primary]");
    if (eerste) eerste.hidden = true;
  });

  /* ---- Een domein zoeken --------------------------------------------------
     Zolang je niets gevraagd hebt staat er geen uitslag: wat eronder hoort te
     staan hangt af van de naam die je intikt, en die is er nog niet. Zodra je
     zoekt dragen de regels jouw naam met hun eigen extensie erachter. */
  (function () {
    var veld = document.getElementById("domain-q");
    var knop = document.getElementById("domain-go");
    var raak = document.getElementById("domain-hit");
    var bezet = document.getElementById("domain-taken");
    var meer = document.getElementById("domain-more");
    if (!veld || !knop || !raak || !bezet || !meer) return;

    /* In het echt vraagt de server dit; hier is het een lijstje, zodat beide
       uitkomsten te zien zijn. */
    var VERGEVEN = ["burgers", "pizza", "sushi", "opining", "shop", "food", "kebab"];

    /* Wie zijn extensie meetypt bedoelt die extensie; de naam ervoor is waar
       we op zoeken. Verder horen in een domeinnaam alleen kleine letters,
       cijfers en streepjes. */
    function leesNaam(tekst) {
      var ruw = tekst.trim().toLowerCase();
      var punt = ruw.lastIndexOf(".");
      var ext = "";
      if (punt > 0 && punt < ruw.length - 1) {
        ext = "." + schoon(ruw.slice(punt + 1));
        ruw = ruw.slice(0, punt);
      }
      return { naam: schoon(ruw), ext: ext.length > 1 ? ext : ".nl" };
    }
    function schoon(tekst) {
      var uit = "";
      tekst.split("").forEach(function (teken) {
        if ((teken >= "a" && teken <= "z") || (teken >= "0" && teken <= "9") || teken === "-") uit += teken;
      });
      return uit;
    }

    function zoek() {
      var gevraagd = leesNaam(veld.value);
      if (!gevraagd.naam) { raak.hidden = true; bezet.hidden = true; meer.hidden = true; veld.focus(); return; }

      /* De gevraagde extensie staat in de uitslag; de andere blijven suggestie. */
      raak.querySelector("[data-ext]").dataset.ext = gevraagd.ext;
      bezet.querySelector("[data-ext]").dataset.ext = gevraagd.ext;
      document.querySelectorAll("#domain-hit [data-ext], #domain-taken [data-ext], #domain-more [data-ext]")
        .forEach(function (titel) { titel.textContent = gevraagd.naam + titel.dataset.ext; });

      /* Een extensie die je zelf vroeg hoort niet nog eens als suggestie. */
      meer.querySelectorAll("[data-ext]").forEach(function (titel) {
        titel.closest(".row").hidden = titel.dataset.ext === gevraagd.ext;
      });

      var vrij = VERGEVEN.indexOf(gevraagd.naam) < 0;
      raak.hidden = !vrij;
      bezet.hidden = vrij;
      meer.hidden = false;

      /* De koopknop neemt mee waar hij over gaat. */
      var afrekenen = document.getElementById("buy-domain");
      if (afrekenen) afrekenen.textContent = gevraagd.naam + gevraagd.ext;
    }

    knop.addEventListener("click", zoek);
    veld.addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); zoek(); }
    });

    /* Een volgend bezoek begint weer blanco. */
    document.addEventListener("click", function (e) {
      if (!e.target.closest('[data-sub="domain-buy"]')) return;
      veld.value = "";
      raak.hidden = true;
      bezet.hidden = true;
      meer.hidden = true;
    });
  })();

  /* ========================================================================
     12. TOETSENBORD
     ======================================================================== */
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") {
      /* Bovenste laag eerst: het zoekpaneel ligt over alles, en de drawer
         kan over de settings-overlay heen liggen. */
      if (pop) { sluitPop(); return; }
      if (root.dataset.search === "open") { closeSearch(); return; }
      if (root.dataset.drawer === "open") { setDrawer(false); return; }
      /* Binnen settings eerst een niveau omhoog, pas daarna sluiten. */
      if (backFromSub()) return;
      if (root.dataset.settings === "open") { closeSettings(); return; }
    }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      document.getElementById("global-search").focus();
    }
  });

  /* ---- Demostand via de adresbalk ----------------------------------------
     De verificatie komt in het echt van Pay.nl, dus er is geen knop om hem te
     laten mislukken. Voor het tonen van een scherm kan het wel met ?demo= in
     de link: failed (afgewezen, uitbetalingen gepauzeerd), pending (in
     behandeling), setup (account wordt aangemaakt), done (akkoord, de stand
     waarin de pagina normaal staat) of off (nog niets ingesteld). De link
     opent meteen de betaalpagina. */
  var demoStand = new URLSearchParams(location.search).get("demo") ||
                  new URLSearchParams(location.hash.slice(1)).get("demo");
  if (demoStand) {
    btnSettings.click();
    var demoItem = setNav.querySelector('.nav__item[data-set="payments"]');
    if (demoItem) demoItem.click();
    clearTimeout(verificatieTimer);
    if (demoStand === "off") {
      zetBetaalStand("off");
    } else {
      zetBetaalStand("on");
      zetVerificatie(["setup", "pending", "done"].indexOf(demoStand) >= 0 ? demoStand : "failed");
    }
  }

  /* ---- Betaalmethodes aan- en uitzetten -----------------------------------
     Uitzetten gaat via een vraag, want vanaf dat moment kan een klant er niet
     meer mee afrekenen. Aanzetten mag meteen: dat kan niets kapotmaken. De
     rij blijft staan, maar het logo verliest zijn kleur en er komt Disabled
     bij te staan. */
  var methodeVenster = document.getElementById("method-dialog");

  if (methodeVenster) {
    var methodeRij = null;

    function zetMethode(rij, uit) {
      rij.classList.toggle("is-off", uit);
      rij.querySelector(".mrow__badge").hidden = !uit;
      rij.querySelector("[data-method-toggle]").textContent = uit ? "Enable" : "Disable";
      showToast(rij.querySelector(".mrow__name").textContent + (uit ? " disabled" : " enabled"));
    }

    document.addEventListener("click", function (e) {
      var item = e.target.closest("[data-method-toggle]");
      if (!item) return;
      var rij = item.closest(".mrow");
      if (rij.classList.contains("is-off")) { zetMethode(rij, false); return; }

      var naam = rij.querySelector(".mrow__name").textContent;
      methodeRij = rij;
      document.getElementById("method-dialog-title").textContent = "Disable " + naam;
      document.getElementById("method-dialog-text").textContent =
        "Your customers will not be able to pay directly with " + naam + ". There are no " +
        "extra fees for using " + naam + " and removing it may reduce your conversion.";
      document.getElementById("method-confirm").textContent = "Disable " + naam;
      methodeVenster.hidden = false;
    });

    document.getElementById("method-confirm").addEventListener("click", function () {
      if (methodeRij) zetMethode(methodeRij, true);
      methodeVenster.hidden = true;
    });
  }

  /* ---- Beleidsteksten schrijven -------------------------------------------
     Twee teksten: privacy en voorwaarden. Het venster schrijft in een
     contenteditable met execCommand. Dat is oude techniek, maar het werkt in
     elke browser en er hoeft geen bibliotheek voor mee. Wie dit echt bouwt
     vervangt het door de editor die de rest van het product gebruikt. */
  var beleidVenster = document.getElementById("policy-dialog");

  if (beleidVenster) {
    var BELEID = {
      privacy: {
        titel: "Privacy policy",
        sjabloon:
          "<h2>Privacy policy</h2>" +
          "<p>This policy explains which personal data we collect when you order with us, why we need it and how long we keep it.</p>" +
          "<h3>What we collect</h3>" +
          "<ul><li>Your name, address, phone number and email address</li>" +
          "<li>What you ordered and what you paid</li>" +
          "<li>Notes you add to an order, such as an allergy</li></ul>" +
          "<h3>Why we need it</h3>" +
          "<p>We use your details to prepare and deliver your order, to handle payment and to answer questions about it. We do not sell your details to anyone.</p>" +
          "<h3>How long we keep it</h3>" +
          "<p>We keep order details as long as the tax rules require. You can ask us to remove everything else at any time.</p>" +
          "<h3>Your rights</h3>" +
          "<p>You can ask to see, correct or remove your data. Send us an email and we will answer within one month.</p>"
      },
      terms: {
        titel: "Terms and conditions",
        sjabloon:
          "<h2>Terms and conditions</h2>" +
          "<p>These terms apply to every order you place with us.</p>" +
          "<h3>Orders</h3>" +
          "<p>An order is final once you have paid. Check your address and phone number before you confirm, because we use them to reach you.</p>" +
          "<h3>Prices</h3>" +
          "<p>All prices include VAT. Delivery costs are shown before you pay.</p>" +
          "<h3>Delivery and collection</h3>" +
          "<p>The time we show is an estimate. If your order is going to be late we let you know.</p>" +
          "<h3>Cancelling</h3>" +
          "<p>Because we prepare food to order, an order cannot be cancelled once the kitchen has started. Call us and we will see what is possible.</p>" +
          "<h3>Something wrong</h3>" +
          "<p>Let us know the same day and we will put it right.</p>"
      }
    };

    var beleidRij = null;
    var beleidVak = document.getElementById("policy-body");
    var beleidOpslaan = document.getElementById("policy-save");

    /* Save hoort niets te doen zolang er niets staat, en ook niet als je de
       tekst weer precies zo achterlaat als je hem vond. */
    var beleidStart = "";
    function zetBeleidKlaar() {
      var nu = beleidVak.innerHTML.trim();
      beleidOpslaan.disabled = !beleidVak.textContent.trim() || nu === beleidStart;
    }

    document.addEventListener("click", function (e) {
      var rij = e.target.closest("[data-policy]");
      if (!rij) return;
      beleidRij = rij;
      var soort = BELEID[rij.dataset.policy];
      document.getElementById("policy-dialog-title").textContent = soort.titel;
      beleidVak.innerHTML = rij.dataset.policyText || "";
      beleidStart = beleidVak.innerHTML.trim();
      document.getElementById("policy-block").value = "p";
      document.getElementById("policy-note").hidden = true;
      document.getElementById("policy-disclaimer").setAttribute("aria-expanded", "false");
      zetBeleidKlaar();
      beleidVenster.hidden = false;
      beleidVak.focus();
    });

    document.getElementById("policy-disclaimer").addEventListener("click", function () {
      var notitie = document.getElementById("policy-note");
      notitie.hidden = !notitie.hidden;
      this.setAttribute("aria-expanded", String(!notitie.hidden));
    });

    document.getElementById("policy-template").addEventListener("click", function () {
      beleidVak.innerHTML = BELEID[beleidRij.dataset.policy].sjabloon;
      beleidVak.focus();
      zetBeleidKlaar();
    });

    /* De knoppen werken op wat je hebt geselecteerd, dus de selectie mag niet
       verdwijnen als je de knop aanraakt. */
    document.querySelector(".editor__bar").addEventListener("pointerdown", function (e) {
      if (e.target.closest(".editor__btn")) e.preventDefault();
    });

    document.querySelector(".editor__bar").addEventListener("click", function (e) {
      var knop = e.target.closest(".editor__btn");
      if (!knop) return;
      var cmd = knop.dataset.cmd;
      if (cmd === "createLink") {
        var adres = window.prompt("Link to which address?", "https://");
        if (!adres) return;
        document.execCommand("createLink", false, adres);
      } else {
        document.execCommand(cmd, false, null);
      }
      beleidVak.focus();
      zetBeleidKlaar();
    });

    document.getElementById("policy-block").addEventListener("change", function () {
      document.execCommand("formatBlock", false, this.value);
      beleidVak.focus();
      zetBeleidKlaar();
    });

    beleidVak.addEventListener("input", zetBeleidKlaar);

    /* Opgeslagen: de rij onthoudt de tekst en zegt voortaan dat er iets staat. */
    document.getElementById("policy-save").addEventListener("click", function () {
      beleidRij.dataset.policyText = beleidVak.innerHTML;
      var stand = beleidRij.querySelector("[data-policy-badge]");
      stand.textContent = "Published";
      stand.className = "badge badge--active";
      beleidVenster.hidden = true;
      showToast(BELEID[beleidRij.dataset.policy].titel + " saved");
    });
  }
  /* ---- Rekening: betaalmethodes -------------------------------------------
     De methodes voor de rekening van Opining zelf staan in hetzelfde vak als
     de knop eronder. De keuze bovenin het venster bepaalt de velden, de titel
     en de knop: een kaart of een incasso. Van een kaart houden we alleen de
     laatste vier cijfers vast; de rest is in het echt iets voor de
     betaaldienst, niet voor ons. */
  var pmVenster = document.getElementById("paymethod-dialog");

  if (pmVenster) {
    var pmVak = document.getElementById("bill-methods");
    var pmHoofd = document.getElementById("bill-primary");
    var pmKnop = document.getElementById("pm-add");
    var pmTitel = document.getElementById("paymethod-dialog-title");
    var pmSoortVeld = document.getElementById("pm-kind");
    var pmPrimair = document.getElementById("pm-primary");
    var pmNummer = document.getElementById("pm-number");
    var pmVervalt = document.getElementById("pm-exp");
    var pmCode = document.getElementById("pm-cvc");
    var pmNaam = document.getElementById("pm-name");
    var pmVoor = document.getElementById("pm-first");
    var pmAchter = document.getElementById("pm-last");
    var pmMail = document.getElementById("pm-mail");
    var pmIban = document.getElementById("pm-iban");
    var pmVelden = [pmNummer, pmVervalt, pmCode, pmNaam, pmVoor, pmAchter, pmMail, pmIban];

    /* Het merk volgt uit het eerste cijfer, zoals elke kassa het doet. */
    function pmMerk(nummer) {
      var eerste = nummer.charAt(0);
      if (eerste === "4") return { naam: "Visa", logo: "img/pay/visa.svg" };
      if (eerste === "5") return { naam: "Mastercard", logo: "img/pay/mastercard.svg" };
      if (eerste === "6") return { naam: "Maestro", logo: "img/pay/maestro.svg" };
      return { naam: "Card", logo: "" };
    }

    function pmCijfers(veld) { return veld.value.replace(/\D/g, ""); }
    function pmIbanSchoon() { return pmIban.value.toUpperCase().replace(/[^A-Z0-9]/g, ""); }
    function pmSepa() { return pmSoortVeld.value === "sepa"; }

    /* De knop gaat pas aan als de velden samen een kaart of een rekening
       kunnen zijn. We rekenen niets na: dat doet de betaaldienst. */
    function zetPmKlaar() {
      if (pmSepa()) {
        pmKnop.disabled = !(/^[A-Z]{2}\d{2}[A-Z0-9]{10,26}$/.test(pmIbanSchoon()) &&
          pmVoor.value.trim() && pmAchter.value.trim() &&
          /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(pmMail.value.trim()));
        return;
      }
      pmKnop.disabled = !(pmCijfers(pmNummer).length >= 12 &&
        pmCijfers(pmVervalt).length === 4 &&
        pmCijfers(pmCode).length >= 3 &&
        pmNaam.value.trim().length > 1);
    }

    pmVelden.forEach(function (v) { v.addEventListener("input", zetPmKlaar); });

    /* De keuze bepaalt welke velden erbij horen, en hoe het venster heet. */
    pmSoortVeld.addEventListener("change", function () {
      pmVenster.querySelectorAll("[data-pm-fields]").forEach(function (blok) {
        blok.hidden = blok.dataset.pmFields !== pmSoortVeld.value;
      });
      pmTitel.textContent = pmSepa() ? "Add SEPA direct debit" : "Add credit card";
      pmKnop.textContent = pmSepa() ? "Add SEPA Direct Debit" : "Save card";
      zetPmKlaar();
    });

    /* Nummer in blokjes van vier en de datum met een schuine streep: zo staat
       het op de kaart, en zo zie je meteen of je je vertikt hebt. */
    pmNummer.addEventListener("input", function () {
      this.value = pmCijfers(this).slice(0, 19).replace(/(.{4})(?=.)/g, "$1 ");
    });
    pmVervalt.addEventListener("input", function () {
      var c = pmCijfers(this).slice(0, 4);
      this.value = c.length > 2 ? c.slice(0, 2) + " / " + c.slice(2) : c;
    });
    pmCode.addEventListener("input", function () {
      this.value = pmCijfers(this).slice(0, 4);
    });
    /* Een IBAN lees je in blokjes van vier, net als op een bankafschrift. */
    pmIban.addEventListener("input", function () {
      this.value = pmIbanSchoon().slice(0, 34).replace(/(.{4})(?=.)/g, "$1 ");
    });

    /* De bovenste is de primaire; de rest is reserve, voor als die wordt
       geweigerd. */
    function pmStanden() {
      [].slice.call(pmVak.querySelectorAll(".payrow")).forEach(function (rij, i) {
        var stand = rij.querySelector(".badge");
        stand.textContent = i === 0 ? "Primary" : "Backup";
        stand.className = i === 0 ? "badge badge--draft" : "badge badge--muted";
        rij.querySelector("[data-pm-primary]").hidden = i === 0;
      });
      pmSpiegel();
    }

    /* Op de rekeningpagina zelf staat alleen waar we van afschrijven. Beheren
       gebeurt in het profiel, dus die regel krijgt een potlood in plaats van
       een menu. Zolang er niets is, staat er de knop die het profiel opent. */
    function pmSpiegel() {
      if (!pmHoofd) return;
      var eerste = pmVak.querySelector(".payrow");
      var oud = pmHoofd.querySelector(".payrow");
      if (oud) oud.remove();
      pmHoofd.querySelector(".addrow").hidden = !!eerste;
      if (!eerste) return;

      var kopie = eerste.cloneNode(true);
      kopie.querySelector(".payrow__menu").remove();
      kopie.querySelector(".badge").remove();
      var pen = document.createElement("button");
      pen.className = "icon-btn payrow__menu";
      pen.type = "button";
      pen.setAttribute("aria-label", "Manage payment methods");
      pen.dataset.sub = "billing-profile";
      pen.dataset.subTitle = "Billing profile";
      pen.dataset.subLead = "Your payment methods, tax ID and billing address.";
      pen.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-edit"/></svg>';
      kopie.appendChild(pen);
      pmHoofd.insertBefore(kopie, pmHoofd.querySelector(".addrow"));
    }

    /* Het venster begint elke keer leeg, op een kaart. */
    document.addEventListener("click", function (e) {
      if (!e.target.closest('[data-dialog="paymethod-dialog"]')) return;
      pmVelden.forEach(function (v) { v.value = ""; });
      pmSoortVeld.value = "card";
      pmPrimair.checked = !pmVak.querySelector(".payrow");
      pmSoortVeld.dispatchEvent(new Event("change"));
    });

    pmKnop.addEventListener("click", function () {
      var sepa = pmSepa();
      var merk = sepa ? { naam: "SEPA Direct Debit", logo: "img/pay/sepa.svg" }
                      : pmMerk(pmCijfers(pmNummer));
      var laatste = sepa ? pmIbanSchoon().slice(-4) : pmCijfers(pmNummer).slice(-4);
      var naam = sepa ? merk.naam + " ending in " + laatste
                      : merk.naam + " •••• " + laatste;

      var rij = document.createElement("div");
      rij.className = "payrow";
      rij.innerHTML =
        '<span class="pm__mark" aria-hidden="true"></span>' +
        '<span class="payrow__name"></span>' +
        '<span class="badge badge--draft">Primary</span>' +
        '<span class="sort payrow__menu">' +
          '<button class="icon-btn sort__btn" type="button" aria-haspopup="true" aria-expanded="false">' +
            '<svg class="icon" aria-hidden="true"><use href="#i-dots"/></svg></button>' +
          '<div class="sort__menu sort__menu--kort" role="menu" hidden>' +
            '<button class="sort__item" type="button" role="menuitem" data-pm-primary>Make primary</button>' +
            '<button class="sort__item sort__item--danger" type="button" role="menuitem" data-pm-remove>Delete</button>' +
          '</div>' +
        '</span>';
      var vakje = rij.querySelector(".pm__mark");
      if (merk.logo) vakje.innerHTML = '<img src="' + merk.logo + '" alt="" />';
      else vakje.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-card"/></svg>';
      rij.querySelector(".payrow__name").textContent = naam;
      rij.querySelector(".sort__btn").setAttribute("aria-label", "Actions for " + naam);

      /* Aangevinkt: bovenaan, en dus primair. Anders onderaan als reserve. */
      if (pmPrimair.checked) pmVak.insertBefore(rij, pmVak.firstElementChild);
      else pmVak.insertBefore(rij, pmVak.querySelector(".addrow"));
      pmStanden();
      pmVenster.hidden = true;
      showToast("Payment method added");
    });

    /* De twee voorbeeldregels staan in de HTML; hiermee krijgen ze meteen de
       juiste stand en staat de primaire ook op de rekeningpagina. */
    pmStanden();

    pmVak.addEventListener("click", function (e) {
      var rij = e.target.closest(".payrow");
      if (!rij) return;
      if (e.target.closest("[data-pm-primary]")) {
        pmVak.insertBefore(rij, pmVak.firstElementChild);
        pmStanden();
        showToast("Primary payment method changed");
      } else if (e.target.closest("[data-pm-remove]")) {
        rij.remove();
        pmStanden();
        showToast("Payment method removed");
      }
    });
  }

  /* Het btw-nummer: één nummer, dus geen lijst maar een regel die je beheert.
     Na het opslaan gaat het naar VIES; zolang dat loopt staat er Checking. */
  var vatVenster = document.getElementById("vat-dialog");

  if (vatVenster) {
    var vatVeld = document.getElementById("vat-number");
    var vatFout = document.getElementById("vat-error");
    var vatKnop = document.getElementById("vat-add");
    var vatWaarde = document.getElementById("bill-vat-value");
    var vatStand = document.getElementById("bill-vat-badge");
    var vatNotitie = document.getElementById("bill-vat-note");
    var vatTimer = null;
    /* Negen cijfers, een B en twee cijfers, met NL ervoor of niet. Genoeg om
       een typfout te zien; de echte controle doet VIES. */
    var VAT_VORM = /^(NL)?\d{9}B\d{2}$/;

    function vatSchoon() { return vatVeld.value.toUpperCase().replace(/[^A-Z0-9]/g, ""); }

    /* Dezelfde vorm als bij opslaan: de knop gaat pas aan als het nummer klopt. */
    function zetVatKlaar() { vatKnop.disabled = !VAT_VORM.test(vatSchoon()); }

    vatVeld.addEventListener("input", function () {
      vatFout.hidden = true;
      vatVeld.classList.remove("input--error");
      zetVatKlaar();
    });

    /* Het venster opent leeg als er nog niets staat, en anders met wat er al
       ingevuld was; de knop zegt dan ook iets anders. */
    document.addEventListener("click", function (e) {
      if (!e.target.closest('[data-dialog="vat-dialog"]')) return;
      var gezet = vatVaststaat();
      vatVeld.value = gezet || "";
      vatFout.hidden = true;
      document.getElementById("vat-dialog-title").textContent = gezet ? "Change VAT number" : "Add tax info";
      vatKnop.textContent = gezet ? "Save" : "Add VAT number";
      zetVatKlaar();
      setTimeout(function () { vatVeld.focus(); }, 0);
    });

    function vatVaststaat() {
      var nu = vatWaarde.textContent.trim();
      return nu === "Not set" ? "" : nu;
    }

    vatKnop.addEventListener("click", function () {
      var nummer = vatSchoon();
      if (!VAT_VORM.test(nummer)) {
        vatFout.hidden = false;
        vatVeld.classList.add("input--error");
        vatVeld.focus();
        return;
      }
      vatWaarde.textContent = nummer;
      vatStand.textContent = "Being verified";
      vatStand.className = "badge badge--pending";
      vatStand.hidden = false;
      vatNotitie.hidden = false;
      vatVenster.hidden = true;
      showToast("VAT number saved");
      clearTimeout(vatTimer);
      vatTimer = setTimeout(function () {
        vatStand.textContent = "Verified";
        vatStand.className = "badge badge--active";
        vatNotitie.hidden = true;
      }, 2500);
    });
  }

  /* Het adres van de zaak. Zelfde afspraak als bij het factuuradres: Save
     gaat pas aan als er iets veranderd is en het nodige is ingevuld. De regel
     in de lijst draagt daarna wat er staat, zodat je het ziet zonder het
     venster te openen. */
  var winkelVenster = document.getElementById("store-address-dialog");

  if (winkelVenster) {
    var winkelVelden = ["store-addr-company", "store-addr-street", "store-addr-zip", "store-addr-city"]
      .map(function (id) { return document.getElementById(id); });
    var winkelKnop = document.getElementById("store-addr-save");

    function winkelStand() {
      return winkelVelden.map(function (v) { return v.value.trim(); }).join("|");
    }

    var winkelBewaard = winkelStand();

    /* Een adres zonder straat of plaats is geen adres; de naam van de zaak
       staat elders al, dus die mag leeg blijven. */
    winkelVenster.addEventListener("input", function () {
      winkelKnop.disabled = winkelStand() === winkelBewaard ||
        !winkelVelden[1].value.trim() || !winkelVelden[3].value.trim();
    });

    winkelKnop.addEventListener("click", function () {
      var post = winkelVelden[2].value.trim().toUpperCase();
      document.getElementById("store-address").textContent =
        [winkelVelden[1].value.trim(), (post + " " + winkelVelden[3].value.trim()).trim()]
          .filter(Boolean).join(", ");
      winkelBewaard = winkelStand();
      winkelKnop.disabled = true;
      winkelVenster.hidden = true;
      showToast("Store address saved");
    });
  }

  /* Het factuuradres. Save gaat pas aan als er iets veranderd is, anders is
     het een knop die niets doet. Het land ligt vast en telt dus niet mee. */
  var adresVenster = document.getElementById("address-dialog");

  if (adresVenster) {
    var adresVelden = ["bill-addr-company", "bill-addr-street", "bill-addr-extra", "bill-addr-zip", "bill-addr-city"]
      .map(function (id) { return document.getElementById(id); });
    var adresKnop = document.getElementById("bill-addr-save");

    function adresStand() {
      return adresVelden.map(function (v) { return v.value.trim(); }).join("|");
    }

    var adresBewaard = adresStand();

    adresVelden.forEach(function (v) {
      v.addEventListener("input", function () {
        adresKnop.disabled = adresStand() === adresBewaard ||
          !adresVelden[1].value.trim() || !adresVelden[4].value.trim();
      });
    });

    adresKnop.addEventListener("click", function () {
      var extra = adresVelden[2].value.trim();
      var post = adresVelden[3].value.trim().toUpperCase();
      document.getElementById("bill-address").textContent =
        [adresVelden[1].value.trim(), extra, post + " " + adresVelden[4].value.trim(),
         document.getElementById("bill-addr-country").value]
          .filter(Boolean).join(", ");
      adresBewaard = adresStand();
      adresKnop.disabled = true;
      adresVenster.hidden = true;
      showToast("Billing address saved");
    });
  }

  /* ---- Domeintype wijzigen -------------------------------------------------
     Eén domein is het adres in de balk; de andere wijzen ernaartoe of tonen
     dezelfde pagina onder een tweede naam. Het venster laat zien wat het nu is
     en wat het kan worden; kiezen wat er al staat verandert niets, dus dan
     blijft de knop uit. */
  var domVenster = document.getElementById("domtype-dialog");

  if (domVenster) {
    var domRij = null;
    var domLijst = document.querySelector(".table--domains tbody");
    var domKnop = document.getElementById("domtype-go");

    function domNaam(rij) { return rij.querySelector(".dom__name").textContent.trim(); }
    function domIsPrimair(rij) { return !!rij.querySelector(".pill"); }
    function domKeuze() {
      var g = domVenster.querySelector('[name="domtype"]:checked');
      return g ? g.value : "";
    }

    document.addEventListener("click", function (e) {
      var knop = e.target.closest("[data-domain-type]");
      if (!knop) return;
      domRij = knop.closest("tr");
      var nu = domIsPrimair(domRij) ? "primary" : "redirect";

      document.getElementById("domtype-title").textContent =
        "Change domain type for " + domNaam(domRij);
      domVenster.querySelectorAll(".opt").forEach(function (opt) {
        var veld = opt.querySelector("input");
        veld.checked = veld.value === nu;
        opt.classList.toggle("opt--now", veld.value === nu);
      });
      domKnop.disabled = true;
      domVenster.hidden = false;
    });

    domVenster.addEventListener("change", function (e) {
      if (e.target.name !== "domtype") return;
      var nu = domIsPrimair(domRij) ? "primary" : "redirect";
      domKnop.disabled = domKeuze() === nu;
    });

    /* Een nieuw primair domein gaat naar boven en krijgt het label; het oude
       zakt eronder en wijst er voortaan naartoe. */
    domKnop.addEventListener("click", function () {
      var keuze = domKeuze();
      var naam = domNaam(domRij);
      domVenster.hidden = true;

      if (keuze !== "primary") {
        showToast(naam + (keuze === "alias" ? " shows the same page under its own name"
                                            : " now redirects to your primary domain"));
        return;
      }

      maakPrimair(domRij);
      showToast(naam + " is now your primary domain");
    });

    /* Een nieuw primair domein gaat naar boven en krijgt het label; het oude
       zakt eronder en wijst er voortaan naartoe. Het icoon zegt waar de rij
       voor staat: een wereldbol voor het adres zelf, een verwijzing voor de
       rest. */
    function maakPrimair(rij) {
      var oud = [].slice.call(domLijst.querySelectorAll("tr[data-domain]"))
        .filter(function (r) { return domIsPrimair(r); })[0];
      if (!oud || oud === rij) return;
      var label = oud.querySelector(".pill");
      oud.classList.add("dom-child");
      oud.querySelector(".dom").classList.add("dom--sub");
      oud.querySelector(".dom__icon use").setAttribute("href", "#i-redirect");
      rij.classList.remove("dom-child");
      rij.querySelector(".dom").classList.remove("dom--sub");
      rij.querySelector(".dom__icon use").setAttribute("href", "#i-globe");
      rij.querySelector(".dom").appendChild(label);
      domLijst.insertBefore(rij, oud);
    }

    /* Een rij die app.js zelf toevoegt (gekocht of gekoppeld domein) heeft nog
       een lege actiecel; die vullen we met dezelfde drie knoppen. */
    var DOM_ACTIES = [
      { titel: "Preview domain", icoon: "#i-eye", attr: "data-domain-view" },
      { titel: "Edit DNS settings", icoon: "#i-edit", attr: "data-domain-dns" },
      { titel: "Change domain type", icoon: "#i-globe", attr: "data-domain-type" }
    ];

    function maakDomeinActies(rij) {
      if (rij.querySelector(".domacts")) return;
      var cel = rij.cells[rij.cells.length - 1];
      if (!cel) return;
      var naam = domNaam(rij);
      var vak = document.createElement("span");
      vak.className = "domacts";
      DOM_ACTIES.forEach(function (a) {
        var knop = document.createElement("button");
        knop.className = "icon-btn domact";
        knop.type = "button";
        knop.title = a.titel;
        knop.setAttribute("aria-label", a.titel + " for " + naam);
        knop.setAttribute(a.attr, "");
        knop.innerHTML = '<svg class="icon" aria-hidden="true"><use href="' + a.icoon + '"/></svg>';
        vak.appendChild(knop);
      });
      cel.appendChild(vak);
    }

    /* Op een smal scherm passen drie losse knoppen niet naast de naam, en
       zweven bestaat er niet. Daar wordt het een knop Actions met een menu.
       We bouwen dat menu uit de knoppen die er al staan, zodat er maar een
       plek is waar de acties beschreven worden. */
    function maakDomeinMenu(rij) {
      maakDomeinActies(rij);
      var acts = rij.querySelector(".domacts");
      if (!acts || rij.querySelector(".domenu")) return;

      var items = [].map.call(acts.querySelectorAll(".domact"), function (knop) {
        var item = document.createElement("button");
        item.className = "sort__item";
        item.type = "button";
        item.setAttribute("role", "menuitem");
        ["data-domain-view", "data-domain-dns", "data-domain-type"].forEach(function (naam) {
          if (knop.hasAttribute(naam)) item.setAttribute(naam, "");
        });
        item.innerHTML = '<svg class="icon" aria-hidden="true"><use href="' +
          knop.querySelector("use").getAttribute("href") + '"/></svg>';
        item.appendChild(document.createTextNode(knop.title));
        return item;
      });

      var vak = document.createElement("span");
      vak.className = "sort domenu";
      var knop = document.createElement("button");
      knop.className = "btn btn--ghost sort__btn domenu__btn";
      knop.type = "button";
      knop.setAttribute("aria-haspopup", "true");
      knop.setAttribute("aria-expanded", "false");
      knop.textContent = "Actions";
      var menu = document.createElement("div");
      menu.className = "sort__menu domenu__menu";
      menu.setAttribute("role", "menu");
      menu.hidden = true;
      items.forEach(function (i) { menu.appendChild(i); });
      vak.append(knop, menu);
      acts.parentNode.appendChild(vak);
    }

    domLijst.querySelectorAll("tr[data-domain]").forEach(maakDomeinMenu);
    /* Een rij die er later bij komt (gekocht of gekoppeld domein) krijgt het
       menu zodra hij in de lijst staat. */
    new MutationObserver(function (lijsten) {
      lijsten.forEach(function (l) {
        [].forEach.call(l.addedNodes, function (n) {
          if (n.nodeType === 1 && n.matches("tr")) maakDomeinMenu(n);
        });
      });
    }).observe(domLijst, { childList: true });

    /* Het potlood bij een rij opent de pagina van dat domein. Wat daar valt te
       regelen hangt af van waar het domein vandaan komt: een domein dat je bij
       ons kocht verleng je hier en staat met contactgegevens in het register,
       een adres uit het abonnement verloopt niet, en bij een domein dat ergens
       anders geregistreerd staat regelt die aanbieder dat allemaal. Ook de
       stand naast de titel, de knop View en de vraag of dit al het primaire
       domein is komen uit de rij waarop je klikte. */
    var detailVak = document.querySelector('[data-set-sub="domain-detail"]');
    var detailDnsTekst = document.getElementById("detail-dns-meta");
    var detailDnsKnop = document.getElementById("detail-dns-go");
    var detailBekijk = document.getElementById("detail-view");
    var detailPrimair = document.getElementById("detail-primary");
    var detailRij = null;

    function domSoort(rij) {
      if (rij.hasAttribute("data-domain-ours")) return "ours";
      if (domNaam(rij).toLowerCase().slice(-14) === ".myopining.com") return "plan";
      return "extern";
    }

    /* Op een smal scherm staat deze regel ook in het puntjesmenu; daar hoort
       hij net zo goed weg te vallen. */
    function toonPrimair(aan) {
      detailPrimair.hidden = !aan;
      document.querySelectorAll('[data-mirror="detail-primary"]').forEach(function (el) {
        el.hidden = !aan;
      });
    }

    function domStand(rij) {
      var b = rij.querySelector(".badge");
      return b ? b.textContent.trim() : "";
    }

    function toonKaart(naam, aan) {
      var kaart = detailVak.querySelector('[data-dcard="' + naam + '"]');
      if (kaart) kaart.hidden = !aan;
    }

    function openDomeinPagina(rij) {
      if (!rij || !detailVak) return;
      detailRij = rij;
      var naam = domNaam(rij);
      var soort = domSoort(rij);

      toonKaart("renewal", soort === "ours");
      toonKaart("plan", soort === "plan");
      toonKaart("reg", soort === "ours");
      toonKaart("provider", soort === "extern");

      detailDnsTekst.textContent = soort === "extern"
        ? "Records and nameservers live at your provider"
        : "Records and nameservers for this domain";

      detailVak.dataset.subBadge = domStand(rij);
      detailBekijk.href = "https://" + naam;
      toonPrimair(!domIsPrimair(rij));

      var verloopt = detailVak.querySelector("[data-domain-expiry]");
      var onder = soort === "ours"
        ? "Managed by Opining \u00b7 Expires on " + (verloopt ? verloopt.textContent : "")
        : soort === "plan"
        ? "Managed by Opining \u00b7 Part of your plan"
        : "Connected from your domain provider";

      openSetSub("domain-detail", naam, onder);
    }

    detailDnsKnop.addEventListener("click", function () {
      var naam = detailRij ? domNaam(detailRij) : "this domain";
      /* Bij een domein van elders staan de nameservers bij die aanbieder; de
         records hier gaan pas tellen als de naam naar ons wijst. */
      var eigen = !detailRij || domSoort(detailRij) !== "extern";
      var nsTitel = document.getElementById("dns-ns-title");
      var nsTekst = document.getElementById("dns-ns-meta");
      if (nsTitel) nsTitel.textContent = eigen ? "Opining\u2019s nameservers" : "Your provider\u2019s nameservers";
      if (nsTekst) nsTekst.textContent = eigen
        ? "ns1.opining.com and ns2.opining.com"
        : "These records count once " + naam + " answers from ns1.opining.com and ns2.opining.com";
      openSetSub("dns-settings", "DNS settings", "Records and nameservers for " + naam);
    });

    /* Primair maken kan pas als het domein bereikbaar is; daarna verhuist het
       label in de lijst, net als via Change domain type. */
    detailPrimair.addEventListener("click", function () {
      var rij = detailRij || domLijst.querySelector("tr[data-domain-ours]");
      if (!rij) return;
      var naam = domNaam(rij);
      if (domStand(rij) === "Propagating") {
        showToast("Wait until " + naam + " is reachable before making it primary");
        return;
      }
      maakPrimair(rij);
      toonPrimair(false);
      showToast(naam + " is now your primary domain");
    });

    document.getElementById("detail-transfer").addEventListener("click", function () {
      showToast("A domain can be transferred 60 days after you bought it");
    });

    /* De twee andere knoppen in de rij: kijken hoe het domein eruitziet, en
       de DNS-records. Die records staan bij de aanbieder waar het domein
       vandaan komt, behalve bij een domein dat je bij ons kocht. */
    document.addEventListener("click", function (e) {
      var kijk = e.target.closest("[data-domain-view]");
      if (kijk) {
        window.open("https://" + domNaam(kijk.closest("tr")), "_blank", "noopener");
        return;
      }
      var dns = e.target.closest("[data-domain-dns]");
      if (dns) openDomeinPagina(dns.closest("tr"));
    });

  }

  /* ---- DNS-instellingen ---------------------------------------------------
     De records staan per soort in een eigen kaart. Wat wij aanleveren draagt
     een label en kan terug naar die stand; wat je zelf toevoegt kan weg. Het
     venster waarin je een record wijzigt is hetzelfde als waarin je er een
     toevoegt: alleen de uitleg en de naam van het tweede veld verschillen,
     en bij mail komt er een voorkeur bij. */
  var dnsPagina = document.querySelector('[data-set-sub="dns-settings"]');

  if (dnsPagina) {
    var DNS_SOORT = {
      A: { veld: "Points to", prio: false,
           uitleg: "An A record points your domain at an IPv4 address." },
      AAAA: { veld: "Points to", prio: false,
           uitleg: "An AAAA record points your domain at an IPv6 address." },
      CNAME: { veld: "Points to", prio: false,
           uitleg: "A CNAME record points one name at another name." },
      MX: { veld: "Mail server", prio: true,
           uitleg: "An MX record says which server takes the mail for your domain." },
      TXT: { veld: "TXT value", prio: false,
           uitleg: "A TXT record holds text that other services read, for mail or to prove the domain is yours." },
      SRV: { veld: "Target", prio: true,
           uitleg: "An SRV record points a service on your domain at a server." }
    };

    var dnsVenster = document.getElementById("dns-dialog");
    var dnsTitel = document.getElementById("dns-dialog-title");
    var dnsUitleg = document.getElementById("dns-dialog-lead");
    var dnsNaam = document.getElementById("dns-name");
    var dnsNaamFout = document.getElementById("dns-name-error");
    var dnsWaardeVeld = document.getElementById("dns-value");
    var dnsWaardeFout = document.getElementById("dns-value-error");
    var dnsWaardeLabel = document.getElementById("dns-value-label");
    var dnsPrioVak = document.getElementById("dns-prio-field");
    var dnsPrio = document.getElementById("dns-prio");

    var dnsVraag = document.getElementById("dnsreset-dialog");
    var dnsVraagTitel = document.getElementById("dnsreset-title");
    var dnsVraagTekst = document.getElementById("dnsreset-lead");
    var dnsVraagKnop = document.getElementById("dnsreset-go");

    var dnsRij = null;      /* de regel die je wijzigt, of null bij een nieuwe */
    var dnsNieuw = "";      /* het soort van een nieuwe regel */
    var dnsDoe = null;      /* wat de vraag in het rode venster uitvoert */

    function dnsGroep(soort) {
      return dnsPagina.querySelector('[data-dns-soort="' + soort + '"]');
    }

    /* De stand zoals wij hem aanleveren; daar kun je naar terug. */
    var dnsBegin = {};
    dnsPagina.querySelectorAll(".dnsgroep").forEach(function (g) {
      dnsBegin[g.dataset.dnsSoort] = { rijen: g.querySelector("tbody").innerHTML, weg: g.hidden };
    });

    /* De waarde staat vooraan in de cel; een label erachter telt niet mee. */
    function leesWaarde(cel) {
      var eerste = cel.firstChild;
      return eerste ? eerste.textContent.trim() : "";
    }

    function schrijfWaarde(cel, tekst) {
      var eerste = cel.firstChild;
      if (eerste && eerste.nodeType === 3) eerste.textContent = tekst;
      else cel.insertBefore(document.createTextNode(tekst), eerste || null);
    }

    /* Een label als Opining IP klopt alleen zolang de waarde van ons is. */
    function merkBij(rij, cel) {
      var merk = cel.querySelector(".badge");
      if (merk && !rij.dataset.dnsMerk) {
        rij.dataset.dnsMerk = merk.textContent;
        rij.dataset.dnsEcht = leesWaarde(cel);
      }
      if (!rij.dataset.dnsMerk) return;
      var zelfde = leesWaarde(cel) === rij.dataset.dnsEcht;
      if (zelfde && !merk) {
        merk = document.createElement("span");
        merk.className = "badge badge--active";
        merk.textContent = rij.dataset.dnsMerk;
        cel.appendChild(merk);
      }
      if (!zelfde && merk) merk.remove();
    }

    dnsPagina.querySelectorAll("[data-dns-rij]").forEach(function (rij) {
      merkBij(rij, rij.cells[1]);
    });

    /* Een nieuwe regel ziet eruit als de regels die er al staan; alleen is hij
       van jou, dus hij kan weg in plaats van terug naar de standaard. */
    function maakRij(soort, naam, waarde, prio) {
      var rij = document.createElement("tr");
      rij.setAttribute("data-dns-rij", "");
      var cellen = '<td class="dnsrec__naam"></td><td></td>';
      if (DNS_SOORT[soort].prio) cellen += "<td></td>";
      rij.innerHTML = cellen +
        '<td class="dnsrec__acts"><span class="domacts">' +
        '<button class="icon-btn domact" type="button" data-dns-edit aria-label="Edit this record">' +
        '<svg class="icon" aria-hidden="true"><use href="#i-edit"/></svg></button>' +
        '<button class="icon-btn domact" type="button" data-dns-del aria-label="Remove this record">' +
        '<svg class="icon" aria-hidden="true"><use href="#i-trash"/></svg></button>' +
        "</span></td>";
      rij.cells[0].textContent = naam;
      rij.cells[1].textContent = waarde;
      if (DNS_SOORT[soort].prio) rij.cells[2].textContent = prio;
      return rij;
    }

    function soortVan(rij) {
      var groep = rij.closest(".dnsgroep");
      return groep ? groep.dataset.dnsSoort : "A";
    }

    function openVenster(soort, rij) {
      var regels = DNS_SOORT[soort];
      dnsRij = rij || null;
      dnsNieuw = rij ? "" : soort;
      dnsTitel.textContent = (rij ? "Edit " : "Add ") + soort + " record";
      dnsUitleg.textContent = regels.uitleg;
      dnsWaardeLabel.textContent = regels.veld;
      dnsPrioVak.hidden = !regels.prio;
      dnsNaam.value = rij ? rij.cells[0].textContent.trim() : "";
      dnsWaardeVeld.value = rij ? leesWaarde(rij.cells[1]) : "";
      dnsPrio.value = rij && regels.prio ? rij.cells[2].textContent.trim() : "10";
      dnsNaam.classList.remove("input--error");
      dnsWaardeVeld.classList.remove("input--error");
      dnsNaamFout.hidden = true;
      dnsWaardeFout.hidden = true;
      dnsVenster.hidden = false;
      dnsNaam.focus();
    }

    function openVraag(titel, tekst, knop, doen) {
      dnsVraagTitel.textContent = titel;
      dnsVraagTekst.textContent = tekst;
      dnsVraagKnop.textContent = knop;
      dnsDoe = doen;
      dnsVraag.hidden = false;
    }

    function zetGroepTerug(soort) {
      var groep = dnsGroep(soort);
      var begin = dnsBegin[soort];
      if (!groep || !begin) return;
      groep.querySelector("tbody").innerHTML = begin.rijen;
      groep.hidden = begin.weg;
      groep.querySelectorAll("[data-dns-rij]").forEach(function (rij) {
        merkBij(rij, rij.cells[1]);
      });
    }

    dnsPagina.addEventListener("click", function (e) {
      var wijzig = e.target.closest("[data-dns-edit]");
      if (wijzig) {
        var rij = wijzig.closest("tr");
        openVenster(soortVan(rij), rij);
        return;
      }

      var terug = e.target.closest("[data-dns-reset]");
      if (terug) {
        var soort = soortVan(terug.closest("tr"));
        openVraag("Reset " + soort + " record",
          "This puts the " + soort + " record back the way we deliver it, pointing at your store. Anything you changed here is gone.",
          "Reset",
          function () { zetGroepTerug(soort); showToast(soort + " record reset"); });
        return;
      }

      var weg = e.target.closest("[data-dns-del]");
      if (weg) {
        var rijWeg = weg.closest("tr");
        var soortWeg = soortVan(rijWeg);
        openVraag("Remove this " + soortWeg + " record",
          "The record for " + rijWeg.cells[0].textContent.trim() + " stops answering as soon as the change has spread.",
          "Remove",
          function () {
            var groep = rijWeg.closest(".dnsgroep");
            rijWeg.remove();
            if (!groep.querySelector("[data-dns-rij]")) groep.hidden = true;
            showToast(soortWeg + " record removed");
          });
      }
    });

    document.addEventListener("click", function (e) {
      var erbij = e.target.closest("[data-dns-add]");
      if (erbij) openVenster(erbij.dataset.dnsAdd, null);
    });

    document.getElementById("dns-reset-all").addEventListener("click", function () {
      openVraag("Reset DNS settings",
        "Every record goes back the way we deliver it. Records you added yourself are removed.",
        "Reset",
        function () {
          Object.keys(dnsBegin).forEach(zetGroepTerug);
          showToast("DNS settings reset");
        });
    });

    dnsVraagKnop.addEventListener("click", function () {
      dnsVraag.hidden = true;
      if (dnsDoe) dnsDoe();
      dnsDoe = null;
    });

    /* Typen ruimt de melding op: die ging over de vorige poging. */
    [dnsNaam, dnsWaardeVeld].forEach(function (veld) {
      veld.addEventListener("input", function () {
        veld.classList.remove("input--error");
        var fout = veld === dnsNaam ? dnsNaamFout : dnsWaardeFout;
        fout.hidden = true;
      });
    });

    document.getElementById("dns-confirm").addEventListener("click", function () {
      var naam = dnsNaam.value.trim();
      var waarde = dnsWaardeVeld.value.trim();
      var mis = false;
      if (!naam) { dnsNaam.classList.add("input--error"); dnsNaamFout.hidden = false; mis = true; }
      if (!waarde) { dnsWaardeVeld.classList.add("input--error"); dnsWaardeFout.hidden = false; mis = true; }
      if (mis) { (naam ? dnsWaardeVeld : dnsNaam).focus(); return; }

      if (dnsRij) {
        var soort = soortVan(dnsRij);
        dnsRij.cells[0].textContent = naam;
        schrijfWaarde(dnsRij.cells[1], waarde);
        if (DNS_SOORT[soort].prio) dnsRij.cells[2].textContent = dnsPrio.value;
        merkBij(dnsRij, dnsRij.cells[1]);
        dnsVenster.hidden = true;
        showToast(soort + " record updated");
        return;
      }

      var groep = dnsGroep(dnsNieuw);
      groep.querySelector("tbody").appendChild(maakRij(dnsNieuw, naam, waarde, dnsPrio.value));
      groep.hidden = false;
      dnsVenster.hidden = true;
      showToast(dnsNieuw + " record added");
    });
  }

  /* ---- Betrokkenen in de onboarding ---------------------------------------
     Een eenmanszaak heeft een eigenaar; bij een BV of vennootschap moeten alle
     UBO's en tekenbevoegden erbij. De rechtsvorm uit stap 1 bepaalt welke van
     de twee kaarten je in stap 3 ziet. Toevoegen en wijzigen gebeurt in een vak
     dat in diezelfde kaart openklapt: zo blijft de lijst in beeld en verlaat je
     de stap niet. */
  var persoonVak = document.getElementById("person-form");

  if (persoonVak) {
    var rechtsvorm = document.getElementById("biz-legal");
    var lijst = document.getElementById("people-list");
    var persoonRij = null;   /* de regel die je nu bewerkt, of null bij nieuw */

    /* Alleen een eenmanszaak heeft één betrokkene. */
    function alleenEigenaar() {
      return /sole proprietorship/i.test(rechtsvorm.value);
    }

    function zetBetrokkenen() {
      var enkel = alleenEigenaar();
      document.querySelectorAll('[data-people="single"]').forEach(function (kaart) {
        kaart.dataset.off = enkel ? "" : "ja";
      });
      document.querySelectorAll('[data-people="multi"]').forEach(function (kaart) {
        kaart.dataset.off = enkel ? "ja" : "";
      });
      /* Het UBO-register bestaat alleen voor een rechtspersoon; een
         eenmanszaak hoeft dat uittreksel dus niet aan te leveren. */
      document.querySelectorAll("[data-ubo-doc]").forEach(function (rij) {
        rij.hidden = enkel;
      });
    }

    rechtsvorm.addEventListener("change", function () {
      zetBetrokkenen();
      /* Opnieuw tekenen waar je staat, niet doorsturen: de rechtsvorm kies je
         in stap 1. Hij bepaalt wel hoeveel stappen er zijn, dus de teller moet
         meteen kloppen; sta je toevallig op stap 3, dan wisselt daar ook de
         juiste kaart. */
      if (resetWiz && wizStapNu) resetWiz(wizStapNu());
    });
    zetBetrokkenen();

    /* Het percentage hoort bij een financieel belang; bij de andere twee
       standen zegt het niets, dus dan staat het er ook niet. */
    var uboKeuze = document.getElementById("person-ubo");
    function zetUboVelden() {
      var soort = uboKeuze.value;
      document.getElementById("person-pct-field").hidden = soort !== "Financial interest";
      document.getElementById("person-kind-field").hidden = soort === "No UBO";
    }
    uboKeuze.addEventListener("change", zetUboVelden);

    var velden = ["first", "last", "lang", "street", "nr", "zip", "city", "country",
                  "dob", "nat", "pep", "sign", "ubo", "pct"];

    function veld(naam) { return document.getElementById("person-" + naam); }

    /* Waar het veldenvak hoort zolang niemand bewerkt wordt; van daaruit
       verhuist het heen en weer. */
    var persoonThuis = persoonVak.parentNode;
    var persoonAnker = persoonVak.nextSibling;
    var persoonKnop = document.querySelector("[data-person-add]");
    /* De lijst staat er pas als er iemand in staat. */
    function heeftBetrokkenen() {
      return !!lijst.querySelector("[data-person]:not([data-person-new])");
    }

    function zelfVak() { return lijst.querySelector("[data-person-self]"); }

    function zetLijstStand() {
      lijst.hidden = !heeftBetrokkenen();
      persoonKnop.hidden = !!persoonRij;
      /* Dezelfde knop onderaan de samenvatting hoort ook weg zolang de velden
         openstaan; die wordt in zetOverzichtPersonen gemaakt. */
      var bijOverzicht = document.querySelector("[data-review-add]");
      if (bijOverzicht) bijOverzicht.hidden = !!persoonRij;
    }

    /* De velden vullen met wat er van iemand bekend is; bij een nieuwe
       betrokkene met de standen die het vaakst kloppen. */
    function vulVelden(vak, nieuw) {
      var g = vak ? vak.dataset : {};
      velden.forEach(function (naam) {
        var el = veld(naam);
        var w = g["person" + naam.charAt(0).toUpperCase() + naam.slice(1)] || "";
        if (el.tagName === "SELECT") el.value = w || el.options[0].value;
        else el.value = w;
      });
      if (nieuw) {
        veld("country").value = "Netherlands";
        veld("ubo").value = "Financial interest";
        veld("sign").value = "Authorised to sign on their own";
        veld("pct").value = "0%";
      }
      zetUboVelden();
    }

    /* Stap 3 gaat over jezelf: de velden staan gewoon in de kaart, zonder
       kader en zonder eigen knoppen. Next gaat al verder en legt vast wat er
       staat, net als bij de uitbetaling. */
    function openZelf() {
      if (persoonRij) sluitPersoon();
      var vak = zelfVak();
      persoonRij = vak || null;
      vulVelden(vak, !vak);

      document.getElementById("person-form-head").textContent = "Personal details";
      document.querySelector("[data-person-remove]").hidden = true;
      document.querySelector("[data-person-cancel]").hidden = true;
      document.getElementById("person-save").hidden = true;
      persoonVak.classList.add("persform--kaal");

      persoonThuis.insertBefore(persoonVak, persoonAnker);
      persoonVak.hidden = false;
    }

    /* In stap 4 bewerk je iemand in zijn eigen vakje: de regel maakt plaats
       voor de velden, met Cancel en Save eronder. */
    /* Waar een geleende regel vandaan kwam, zodat hij op zijn eigen plek in de
       lijst terugkomt en de volgorde niet verspringt. */
    var persoonTerug = null;
    /* Of de velden uit de samenvatting geleend zijn: dan hoort die sectie na
       sluiten opnieuw opgebouwd te worden. */
    var overzichtBewerkt = false;

    function openPersoon(vak) {
      if (persoonRij) sluitPersoon();
      persoonTerug = null;
      if (!vak) {
        vak = document.createElement("div");
        vak.className = "rev persrow";
        vak.setAttribute("data-person", "");
        vak.setAttribute("data-person-new", "");
        lijst.appendChild(vak);
        lijst.hidden = false;
      }
      persoonRij = vak;
      var nieuw = vak.hasAttribute("data-person-new");
      vulVelden(vak, nieuw);

      /* De tussenkop zegt wat je aan het doen bent: iemand erbij zetten, of
         de gegevens van iemand die er al staat nalopen. */
      document.getElementById("person-form-head").textContent =
        nieuw ? "Add involved person" : "Personal details";
      persoonVak.classList.remove("persform--kaal");
      document.getElementById("person-save").hidden = false;

      /* De regel blijft staan waar hij staat: de velden komen eronder, zodat
         je ziet wie je aan het bewerken bent. */
      var lees = vak.querySelector(".persrow__read");
      /* Jezelf kun je niet uit de lijst halen, en een vak dat nog niemand
         voorstelt hoeft ook niet weg. */
      document.querySelector("[data-person-remove]").hidden =
        !!(vak.hasAttribute("data-person-self") || nieuw);
      document.querySelector("[data-person-cancel]").hidden = false;

      vak.appendChild(persoonVak);
      persoonVak.hidden = false;
      zetLijstStand();
      veld("first").focus();
    }

    /* De velden terug op hun plek en het potlood weer in beeld. Een vak dat
       nog niemand voorstelt verdwijnt helemaal. */
    function sluitPersoon() {
      persoonVak.hidden = true;
      persoonThuis.insertBefore(persoonVak, persoonAnker);
      if (persoonRij) {
        if (persoonRij.hasAttribute("data-person-new")) persoonRij.remove();
        else {
          /* Stond het vak in de samenvatting omdat je daar iemand toevoegde,
             dan hoort het nu thuis in de lijst van de betrokkenenstap. */
          if (persoonRij.parentNode !== lijst) {
            if (persoonTerug) persoonTerug.ouder.insertBefore(persoonRij, persoonTerug.na);
            else { lijst.appendChild(persoonRij); lijst.hidden = false; }
          }
        }
      }
      persoonTerug = null;
      overzichtBewerkt = false;
      persoonRij = null;
      zetLijstStand();
    }

    /* Wat er in de regel komt te staan: hoe iemand tekent, en zijn belang. */
    function persoonRegel(soort, pct, teken) {
      var delen = [teken];
      if (soort === "Financial interest") delen.push(pct + " financial interest");
      else if (soort === "Controlling interest") delen.push("controlling interest");
      else delen.push("no UBO");
      return delen.join(" · ");
    }

    function letters(voor, achter) {
      return ((voor.charAt(0) || "") + (achter.charAt(0) || "")).toUpperCase() || "?";
    }
    /* ---- Betrokkenen in de samenvatting ------------------------------------
       Stap 7 heeft een eigen sectie voor de mensen achter de zaak. */
    function tekstDatum(waarde) {
      var d = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/.exec(waarde || "");
      return d ? d[3] + "-" + d[2] + "-" + d[1] : (waarde || "");
    }

    /* De betrokkenen in de samenvatting: een eigen sectie met een blok per
       persoon. Bij een eenmanszaak komt die ene persoon uit de kaart van de
       vertegenwoordiger, bij een BV uit de lijst van stap 3. De sectie wordt
       opnieuw opgebouwd zodra je de stap opent, dus hij loopt nooit achter. */
    function tekstVeld(id) {
      var el = document.getElementById(id);
      return el ? el.value.trim() : "";
    }

    function eigenaarAlsPersoon() {
      var dag = tekstVeld("rep-dd"), maand = tekstVeld("rep-mm"), jaar = tekstVeld("rep-yyyy");
      return {
        naam: [tekstVeld("rep-first"), tekstVeld("rep-last")].filter(Boolean).join(" "),
        voor: tekstVeld("rep-first"),
        achter: tekstVeld("rep-last"),
        geboren: (dag && maand && jaar) ? dag + "-" + maand + "-" + jaar : "",
        nat: "",
        adres: [tekstVeld("rep-street"),
                [tekstVeld("rep-zip"), tekstVeld("rep-city")].filter(Boolean).join(" "),
                tekstVeld("rep-country")].filter(Boolean).join(", "),
        rol: "Owner",
        zelf: true,
        vak: null
      };
    }

    function lijstAlsPersonen() {
      return [].map.call(lijst.querySelectorAll("[data-person]:not([data-person-new])"), function (vak) {
        var g = vak.dataset;
        return {
          naam: g.personName || "",
          voor: g.personFirst || "",
          achter: g.personLast || "",
          geboren: tekstDatum(g.personDob),
          nat: g.personNat || "",
          adres: [[g.personStreet, g.personNr].filter(Boolean).join(" "),
                  [g.personZip, g.personCity].filter(Boolean).join(" "),
                  g.personCountry].filter(Boolean).join(", "),
          rol: persoonRegel(g.personUbo, g.personPct, g.personSign),
          zelf: vak.hasAttribute("data-person-self"),
          vak: vak
        };
      });
    }

    /* De eenmanszaak heeft geen eigen regel maar velden in de stap zelf. Die
       lenen we op dezelfde manier: het vak verhuist naar het blok in de
       samenvatting en gaat daarna terug naar zijn kaart. */
    var repVak   = document.getElementById("rep-fields");
    var repThuis = repVak && repVak.parentNode;
    var repAnker = repVak && repVak.nextSibling;
    var repBlok  = null;

    function repTerug() {
      if (!repVak || !repVak.closest("[data-review-people]")) return;
      repThuis.insertBefore(repVak, repAnker);
      repBlok = null;
    }

    function openEigenaar(blok) {
      repBlok = blok;
      blok.querySelector(".rev__read").hidden = true;
      blok.appendChild(repVak);
      /* Afronden met een knop in plaats van opslaan: deze velden zijn zelf de
         bron, er is niets om apart te bewaren. */
      var acts = document.createElement("div");
      acts.className = "rev__acts persform__acts";
      acts.innerHTML = '<button class="btn btn--primary btn--sm" type="button" data-rep-done>Done</button>';
      blok.appendChild(acts);
      var eerste = repVak.querySelector("input, select");
      if (eerste) eerste.focus();
    }

    function persoonBlok(p) {
      var vak = document.createElement("div");
      vak.className = "rev";
      vak.innerHTML =
        '<div class="rev__head">' +
          '<h4 class="rev__title">Review</h4>' +
          '<button class="icon-btn rev__pen" type="button" data-review-edit>' +
            '<svg class="icon" aria-hidden="true"><use href="#i-edit"/></svg></button></div>' +
        '<div class="rev__read">' +
          '<div class="rev__line"><svg class="icon rev__icon" aria-hidden="true"><use href="#i-customers"/></svg>' +
            '<span class="rev__text"><b data-r-naam></b><span data-r-persoon></span></span></div>' +
          '<div class="rev__line"><svg class="icon rev__icon" aria-hidden="true"><use href="#i-pin"/></svg>' +
            '<span class="rev__text"><b>Residential address</b><span data-r-adres></span></span></div>' +
        '</div>';

      vak.querySelector(".rev__pen").setAttribute("aria-label", "Edit " + p.naam);
      vak.querySelector("[data-r-naam]").textContent = p.naam;
      vak.querySelector("[data-r-persoon]").textContent =
        [p.geboren, p.nat].filter(Boolean).join(" · ");
      vak.querySelector("[data-r-adres]").textContent = p.adres;

      vak.querySelector("[data-review-edit]").addEventListener("click", function () {
        /* De eenmanszaak heeft geen eigen regel; daar lenen we de velden uit
           de stap zelf, zodat ook hier ter plekke uitgeklapt wordt. */
        if (!p.vak) { if (repBlok !== vak) openEigenaar(vak); return; }
        /* Al open: nog eens klikken zou de velden opnieuw inlezen en je
           wijzigingen weggooien. */
        if (persoonVak.closest(".rev") === vak) return;
        /* Alleen de velden komen hierheen, onder de titel Review. De regel met
           naam en stand blijft in de betrokkenenstap staan; hier zou hij
           herhalen wat de kop van de sectie al zegt. */
        openPersoon(p.vak);
        overzichtBewerkt = true;
        vak.querySelector(".rev__read").hidden = true;
        document.getElementById("person-form-head").hidden = true;
        vak.appendChild(persoonVak);
        veld("first").focus();
      });
      return vak;
    }

    /* Een documentregel is de naam van het stuk en een knop; de sectie waar
       hij in staat zegt al van wie het is. De tweede regel blijft leeg tot er
       iets is aangeleverd: daar komt dan het soort te staan.
       Bij het bijwerken na een afwijzing zijn deze stukken al goedgekeurd: dan
       staat er Verified in plaats van een knop (data-doc-ok, zodat stukInOrde
       ze meetelt). */
    function docRegel(soort, titel) {
      return '<div class="row row--static" data-doc="' + soort + '" data-doc-ok>' +
        '<svg class="icon row__icon" aria-hidden="true"><use href="#i-file"/></svg>' +
        '<span class="row__text"><span class="row__title">' + titel + '</span>' +
        '<span class="row__meta" data-doc-file hidden></span></span>' +
        '<span class="docrow__name" data-doc-name hidden></span>' +
        '<span class="badge badge--active u-update">Verified</span>' +
        '<button class="btn btn--ghost btn--sm u-normal" type="button" data-doc-upload>Upload</button>' +
      '</div>';
    }

    /* Elke betrokkene is een eigen sectie in de samenvatting, met zijn naam en
       rol in de kop. Degene die tekent heeft zijn stukken eronder; wie er later
       bij komt levert niets aan. */
    function zetOverzichtPersonen() {
      var volgend = document.getElementById("review-agreement");
      var anker = volgend ? volgend.closest(".card") : document.querySelector(".wiz__terms");
      if (!anker) return;
      /* Staan de eigenaarsvelden nog in zo'n blok, dan eerst terug naar hun
         kaart; anders verdwijnen ze met de oude sectie. */
      repTerug();
      document.querySelectorAll("[data-review-person], [data-review-bij]").forEach(function (oud) {
        oud.remove();
      });

      var mensen = alleenEigenaar() ? [eigenaarAlsPersoon()] : lijstAlsPersonen();
      mensen = mensen.filter(function (p) { return p.naam; });
      if (!mensen.length) return;

      /* Degene die tekent is de eerste betrokkene; die staat als "you" in de
         lijst en levert het identiteitsbewijs aan. */
      var tekenaar = mensen.filter(function (p) { return p.zelf; })[0] || mensen[0];
      var stap = anker.dataset.step || "6";

      /* Boven de losse secties staat de lijst met iedereen die erbij hoort.
         Daar voeg je er ook een toe, in een venster: de lijst blijft zo in
         beeld en het veldenvak hoeft niet tussen de secties door te reizen. */
      var lijstKaart = document.createElement("div");
      /* Bij het bijwerken na een afwijzing telt alleen wat er mis is; een lijst
         met namen die al in hun eigen sectie staan voegt daar niets aan toe. */
      lijstKaart.className = "card card--flush u-normal";
      lijstKaart.setAttribute("data-step", stap);
      lijstKaart.setAttribute("data-review-person", "");
      lijstKaart.hidden = anker.hidden;
      lijstKaart.innerHTML =
        '<button class="cardhead acct__head" type="button" aria-expanded="true" aria-controls="review-people">' +
          '<span class="acct__text"><span class="acct__name">People involved</span>' +
          '<span class="acct__role">Everyone who owns 25% or more of the business, or who may sign for it</span></span>' +
          '<span class="badge badge--active u-normal">Ready to submit</span>' +
          '<span class="badge badge--muted u-update">Done</span>' +
          '<svg class="icon cardhead__chev" aria-hidden="true"><use href="#i-chevron-down"/></svg>' +
        '</button><div class="acct" id="review-people"><div class="rows"></div></div>';

      var regels = lijstKaart.querySelector(".rows");
      mensen.forEach(function (p) {
        var regel = document.createElement("div");
        regel.className = "row row--static";
        /* Alleen de naam: wie het is en wat hij doet staat in zijn eigen
           sectie hieronder. */
        regel.innerHTML = '<span class="row__text"><span class="row__title"></span></span>';
        regel.querySelector(".row__title").textContent = p.naam;
        regels.appendChild(regel);
      });

      /* Een eenmanszaak heeft maar een eigenaar, dus daar niets toe te voegen. */
      if (!alleenEigenaar()) {
        var bij = document.createElement("button");
        bij.className = "row";
        bij.type = "button";
        /* Een eigen naam, want data-person-add zou de gedeelde klikafhandeling
           een tweede keer laten openen. */
        bij.setAttribute("data-review-add", "");
        bij.innerHTML = '<svg class="icon row__icon" aria-hidden="true"><use href="#i-plus-circle"/></svg>' +
          '<span class="row__title">Add person</span>';
        bij.addEventListener("click", openPersoonVenster);
        regels.appendChild(bij);
      }

      anker.parentNode.insertBefore(lijstKaart, anker);

      mensen.forEach(function (p, i) {
        var kaart = document.createElement("div");
        kaart.className = "card card--flush";
        kaart.setAttribute("data-step", stap);
        kaart.setAttribute("data-review-person", "");
        /* Normaal bouwt deze sectie zich op bij een stapwissel en zet toonStap
           hem daarna aan. Bouwen we midden in de stap opnieuw op, dan komt die
           wissel niet; het anker staat in dezelfde stap en weet dus of we
           zichtbaar zijn. */
        kaart.hidden = anker.hidden;

        var id = "review-person-" + (i + 1);
        kaart.innerHTML =
          '<button class="cardhead acct__head" type="button" aria-expanded="true" aria-controls="' + id + '">' +
            '<span class="acct__mark acct__mark--person" aria-hidden="true"></span>' +
            '<span class="acct__text"><span class="acct__name"></span>' +
            '<span class="acct__role"></span></span>' +
            '<span class="badge badge--active u-normal">Ready to submit</span>' +
            '<span class="badge badge--muted u-update">Done</span>' +
            '<svg class="icon cardhead__chev" aria-hidden="true"><use href="#i-chevron-down"/></svg>' +
          '</button><div class="acct" id="' + id + '"></div>';
        /* De rol staat onder de naam in de kop; in het blok eronder zou die
           hetzelfde nog een keer zeggen. */
        kaart.querySelector(".acct__role").textContent = p.zelf
          ? ["Account representative", p.rol].filter(Boolean).join(" · ")
          : p.rol;
        kaart.querySelector(".acct__mark").textContent = letters(p.voor, p.achter);
        kaart.querySelector(".acct__name").textContent = p.naam;

        var body = kaart.querySelector(".acct");
        body.appendChild(persoonBlok(p));

        /* De stukken horen bij degene die tekent, dus onder zijn sectie. */
        if (p === tekenaar) {
          body.insertAdjacentHTML("beforeend",
            '<h4 class="card__subtitle">Confirm your identity</h4>' +
            '<p class="card__sub">Upload the <a class="link" href="#">accepted documents</a>.</p>' +
            '<div class="rows">' +
            docRegel("identity", "Identity document") +
            docRegel("statement", "Bank statement") + '</div>');
        }

        anker.parentNode.insertBefore(kaart, anker);
      });
    }

    /* Toevoegen vanuit de samenvatting: het veldenvak verhuist naar het
       venster. De regel zelf staat intussen in de lijst van de betrokkenen-
       stap, waar hij ook hoort; sluiten brengt het vak weer terug. */
    function openPersoonVenster() {
      var venster = document.getElementById("person-dialog");
      if (!venster) { openPersoon(null); return; }
      openPersoon(null);
      /* De kop van het venster zegt het al; die van het veldenvak zou het
         eronder herhalen. */
      document.getElementById("person-form-head").hidden = true;
      venster.querySelector(".dialog__body").appendChild(persoonVak);
      venster.hidden = false;
      veld("first").focus();
    }

    function inPersoonVenster() {
      return !!(persoonVak && persoonVak.closest("#person-dialog"));
    }

    function sluitPersoonVenster() {
      var venster = document.getElementById("person-dialog");
      if (venster) venster.hidden = true;
    }
    /* Wat er is ingevuld vastleggen. In stap 3 gebeurt dat als je doorloopt,
       in stap 4 met de knop Save; daar hoort dan ook een melding bij. */
    function bewaarPersoon(stil) {
      var voor = veld("first").value.trim();
      var achter = veld("last").value.trim();
      if (!voor || !achter) {
        if (!stil) veld("first").focus();
        return false;
      }

      var vak = persoonRij;
      /* Nog geen vak: dit is de eerste betrokkene, degene die tekent. Hij
         krijgt het label "you" en de stand dat hij zich moet legitimeren. */
      var zelf = false;
      if (!vak) {
        vak = document.createElement("div");
        vak.className = "rev persrow";
        vak.setAttribute("data-person", "");
        vak.setAttribute("data-person-new", "");
        vak.setAttribute("data-person-self", "");
        lijst.appendChild(vak);
        persoonRij = vak;
        zelf = true;
      }
      var nieuw = vak.hasAttribute("data-person-new");

      var lees = vak.querySelector(".persrow__read");
      if (!lees) {
        lees = document.createElement("div");
        lees.className = "row row--static persrow__read";
        lees.innerHTML =
          '<span class="acct__mark acct__mark--person" aria-hidden="true"></span>' +
          '<span class="row__text"><span class="row__title"></span>' +
          '<span class="row__meta" data-person-meta></span></span>' +
          /* Legitimeren hoeft alleen de eerste betrokkene, degene die de
             overeenkomst tekent; de rest krijgt dus geen stand mee. */
          (zelf ? '<span class="badge badge--pending" data-person-status>Identification required</span>' : "") +
          '<button class="icon-btn rev__pen" type="button" data-person-edit>' +
            '<svg class="icon" aria-hidden="true"><use href="#i-edit"/></svg></button>';
        vak.insertBefore(lees, vak.firstChild);
      }

      velden.forEach(function (naam) {
        vak.dataset["person" + naam.charAt(0).toUpperCase() + naam.slice(1)] = veld(naam).value;
      });
      vak.dataset.personName = voor + " " + achter;
      lees.querySelector(".acct__mark").textContent = letters(voor, achter);
      var titel = lees.querySelector(".row__title");
      titel.textContent = voor + " " + achter;
      lees.querySelector("[data-person-meta]").textContent =
        persoonRegel(veld("ubo").value, veld("pct").value, veld("sign").value);
      lees.querySelector("[data-person-edit]").setAttribute("aria-label", "Edit " + voor + " " + achter);

      /* Het vak stelt nu iemand voor; sluiten mag het niet meer weggooien. */
      vak.removeAttribute("data-person-new");
      sluitPersoon();
      if (!stil) showToast(nieuw ? voor + " " + achter + " added" : "Details saved");
      return true;
    }

    document.getElementById("person-save").addEventListener("click", function () {
      /* Voeg je iemand toe vanuit de samenvatting, dan moet die sectie daarna
         opnieuw worden opgebouwd; normaal gebeurt dat alleen bij een stapwissel. */
      var uitOverzicht = vanuitOverzicht() || inPersoonVenster();
      if (!bewaarPersoon(false)) return;
      sluitPersoonVenster();
      if (uitOverzicht) zetOverzichtPersonen();
    });

    /* Bij elke stapwissel: eerst vastleggen wat er in stap 3 is ingevuld, dan
       de samenvatting bijwerken, en in stap 3 de eigen gegevens tonen. */
    document.addEventListener("wiz-stap", function (e) {
      if (!alleenEigenaar() && persoonVak.classList.contains("persform--kaal")
          && !persoonVak.hidden) {
        bewaarPersoon(true);
      } else if (persoonRij) {
        /* Een vak dat je openliet en niet opsloeg is geen betrokkene: pas als
           je echt iemand toevoegt hoort er een regel te staan. */
        sluitPersoon();
      }
      zetOverzichtPersonen();
      if (e.detail === 3 && !alleenEigenaar()) openZelf();
    });
    zetLijstStand();

    /* Opnieuw beginnen: de betrokkenen van de vorige rechtsvorm gaan eruit. */
    document.addEventListener("wiz-herstart", function () {
      if (persoonRij) sluitPersoon();
      lijst.querySelectorAll("[data-person]").forEach(function (rij) { rij.remove(); });
      zetLijstStand();
    });

    /* Werk je iemand bij vanuit de samenvatting, dan staat die sectie met een
       verborgen blok en een geleende regel; na sluiten moet hij opnieuw. */
    function vanuitOverzicht() {
      return overzichtBewerkt || !!(persoonRij && persoonRij.closest("[data-review-person]"));
    }

    document.addEventListener("click", function (e) {
      if (e.target.closest("[data-person-add]")) { openPersoon(null); return; }
      if (e.target.closest("[data-person-cancel]")) {
        var uitOverzicht = vanuitOverzicht() || inPersoonVenster();
        sluitPersoon();
        sluitPersoonVenster();
        if (uitOverzicht) zetOverzichtPersonen();
        return;
      }
      var wijzig = e.target.closest("[data-person-edit]");
      if (wijzig) {
        var rij = wijzig.closest("[data-person]");
        /* Het potlood blijft staan terwijl je bewerkt; nog eens klikken moet
           de velden niet opnieuw inlezen en je wijzigingen weggooien. */
        if (rij !== persoonRij) openPersoon(rij);
        return;
      }
      if (e.target.closest("[data-rep-done]")) { zetOverzichtPersonen(); return; }
      var weg = e.target.closest("[data-person-remove]");
      if (weg) {
        /* De knop staat in het veldenvak, en dat vak hoeft niet in de regel
           van die persoon te staan: bij bewerken vanuit de samenvatting of in
           het venster staat het ergens anders. De regel waar we mee bezig zijn
           weten we al. */
        var vak = persoonRij;
        if (!vak) return;
        var naam = vak.dataset.personName || "This person";
        var uitOverzicht = vanuitOverzicht() || inPersoonVenster();
        /* Eerst de velden terug op hun plek, anders verdwijnen ze mee. */
        sluitPersoon();
        vak.remove();
        zetLijstStand();
        sluitPersoonVenster();
        if (uitOverzicht) zetOverzichtPersonen();
        showToast(naam + " removed");
      }
    });
  }

  /* ---- Documenten aanleveren in de onboarding -----------------------------
     Elk vak met data-upload werkt hetzelfde: slepen of kiezen, daarna zie je
     welk bestand erin zit en kun je het vervangen. De stand rechtsboven zegt
     of het stuk er al is. Wat er echt mee gebeurt is iets voor de koppeling
     met Pay.nl; hier laten we zien hoe het eruitziet. */
  var uploadVakken = document.querySelectorAll("[data-upload]");

  if (uploadVakken.length) {
    var UPLOAD_MAX = 25 * 1048576;

    /* De naam die je in stap 1 invult, staat ook bij het stuk dat we van dat
       bedrijf nodig hebben. */
    var naamVeld = document.getElementById("biz-name");
    function zetBedrijfsnaam() {
      var naam = naamVeld.value.trim() || "your business";
      document.querySelectorAll("[data-biz-name]").forEach(function (el) {
        el.textContent = naam;
      });
    }
    naamVeld.addEventListener("input", zetBedrijfsnaam);
    zetBedrijfsnaam();
    var UPLOAD_SOORT = /\.(pdf|jpe?g)$/i;

    function uploadToon(vak, bestand) {
      var zone = vak.querySelector(".drop");
      var stand = vak.querySelector("[data-upload-status]");
      vak.querySelector(".drop__empty").hidden = !!bestand;
      vak.querySelector(".drop__file").hidden = !bestand;
      vak.querySelector(".drop__again").hidden = !bestand;
      zone.classList.toggle("drop--filled", !!bestand);

      if (bestand) {
        var soort = (bestand.name.split(".").pop() || "").toUpperCase();
        vak.querySelector(".drop__kind").textContent = soort === "JPEG" ? "JPG" : soort;
        vak.querySelector(".drop__name").textContent = bestand.name;
        stand.textContent = "Received";
        stand.className = "badge badge--active";
      } else {
        stand.textContent = "Data incomplete";
        stand.className = "badge badge--pending";
      }
      stand.setAttribute("data-upload-status", "");
      /* Leeg, zodat hetzelfde bestand opnieuw kiezen ook weer iets doet. */
      vak.querySelector("input").value = "";
      /* Elders in de stap hangt de tekenknop hiervan af. */
      document.dispatchEvent(new CustomEvent("upload-stand"));
    }

    function uploadNeem(vak, bestand) {
      if (!bestand) return;
      if (!UPLOAD_SOORT.test(bestand.name)) {
        showToast("This file type is not accepted. Use a PDF or JPG.");
        return;
      }
      if (bestand.size > UPLOAD_MAX) {
        showToast("This file is larger than 25 MB.");
        return;
      }
      uploadToon(vak, bestand);
      showToast(vak.querySelector(".rev__title").textContent + " uploaded");
    }

    uploadVakken.forEach(function (vak) {
      var zone = vak.querySelector(".drop");
      var kiezer = vak.querySelector("input");

      ["dragenter", "dragover"].forEach(function (t) {
        zone.addEventListener(t, function (e) { e.preventDefault(); zone.classList.add("is-over"); });
      });
      ["dragleave", "drop"].forEach(function (t) {
        zone.addEventListener(t, function (e) { e.preventDefault(); zone.classList.remove("is-over"); });
      });
      zone.addEventListener("drop", function (e) { uploadNeem(vak, e.dataTransfer.files[0]); });
      kiezer.addEventListener("change", function () { uploadNeem(vak, this.files[0]); });

      vak.addEventListener("click", function (e) {
        if (e.target.closest("[data-upload-pick]")) kiezer.click();
      });
    });
  }

  /* ---- De samenvatting volgt wat er is ingevuld ----------------------------
     De blokken in stap 7 stonden vol met voorbeeldtekst. Ze lezen nu uit de
     velden van stap 1 en 2, zodat de ondernemer zijn eigen gegevens terugziet
     voordat hij de aanvraag verstuurt. */
  var sumVak = document.querySelector("[data-sum-legal]");

  if (sumVak) {
    function sumWaarde(id) {
      var el = document.getElementById(id);
      return el ? el.value.trim() : "";
    }

    function sumZet(kies, tekst, terug) {
      document.querySelectorAll(kies).forEach(function (el) {
        el.textContent = tekst || terug;
      });
    }

    function vulSamenvatting() {
      var naam = sumWaarde("biz-name");
      var kvk = sumWaarde("biz-kvk");
      var btw = sumWaarde("biz-vat");
      var adres = [sumWaarde("biz-street"), sumWaarde("biz-nr")].filter(Boolean).join(" ");
      var plaats = [sumWaarde("biz-zip"), sumWaarde("biz-city")].filter(Boolean).join(" ");
      var land = sumWaarde("biz-addr-country");

      sumZet("[data-sum-name]", naam, "Your business");
      /* Het vierkantje bij de naam: de eerste letter van de zaak. */
      sumZet("[data-sum-mark]", (naam || "O").charAt(0).toUpperCase(), "O");
      sumZet("[data-sum-legal]", sumWaarde("biz-legal"), "Not filled in yet");
      sumZet("[data-sum-ids]", [kvk ? "KVK " + kvk : "", btw ? "VAT " + btw : ""]
        .filter(Boolean).join(" · "), "No registration number yet");
      sumZet("[data-sum-address]", [adres, plaats, land].filter(Boolean).join(", "),
        "No address yet");
      sumZet("[data-sum-category]", sumWaarde("act-category"), "Not chosen yet");
      sumZet("[data-sum-desc]", sumWaarde("act-desc"), "Not described yet");
    }

    /* De stand van een sectie hangt af van de stukken die erin gevraagd
       worden: zolang er een ontbreekt is de sectie niet klaar om te versturen.
       De overeenkomst heeft een eigen stand en blijft hier buiten. */
    function zetSectieStand() {
      document.querySelectorAll(".wiz .card--flush").forEach(function (kaart) {
        var stand = kaart.querySelector(".badge.u-normal");
        if (!stand) return;
        var mist = [].filter.call(kaart.querySelectorAll("[data-doc] [data-doc-file]"),
          function (el) { return el.hidden; }).length;
        stand.textContent = mist
          ? (mist === 1 ? "Document required" : "Documents required")
          : "Ready to submit";
        stand.className = "badge " + (mist ? "badge--pending" : "badge--active") + " u-normal";
      });
    }

    /* Wat de zaak doet, ook hier te wijzigen. De keuzelijst wordt gevuld
       vanuit stap 2, zodat de categorieen op een plek staan en niet uit elkaar
       kunnen lopen. */
    var actKeuze = document.getElementById("rev-category");
    var actBron  = document.getElementById("act-category");
    if (actKeuze && actBron) {
      [].forEach.call(actBron.options, function (o) { actKeuze.add(new Option(o.text, o.value)); });
    }

    var ACT_PAREN = [["rev-category", "act-category"]];

    document.addEventListener("click", function (e) {
      if (!document.getElementById("review-activity")) return;

      if (e.target.closest("#review-activity .rev__pen")) {
        ACT_PAREN.forEach(function (p) {
          if (sumVeld(p[0]) && sumVeld(p[1])) sumVeld(p[0]).value = sumVeld(p[1]).value;
        });
        return;
      }

      if (e.target.closest("#review-activity .rev__save")) {
        ACT_PAREN.forEach(function (p) {
          if (sumVeld(p[0]) && sumVeld(p[1])) sumVeld(p[1]).value = sumVeld(p[0]).value;
        });
        vulSamenvatting();
        zetSectieStand();
      }
    });

    /* De zaak is ook in de samenvatting te wijzigen. Dat mag niet naast de
       velden van stap 1 gaan leven, dus het potlood haalt ze daar op en
       opslaan schrijft ze terug. Daarna kloppen de regels, de documenten en
       de eerste alinea van de overeenkomst weer met elkaar. */
    var BIZ_PAREN = [["rev-type", "biz-legal"], ["rev-name", "biz-name"],
                     ["rev-kvk", "biz-kvk"], ["rev-vat", "biz-vat"],
                     ["rev-zip2", "biz-zip"], ["rev-city2", "biz-city"]];

    function sumVeld(id) { return document.getElementById(id); }

    document.addEventListener("click", function (e) {
      if (!document.getElementById("review-business")) return;

      if (e.target.closest("#review-business .rev__pen")) {
        BIZ_PAREN.forEach(function (p) {
          if (sumVeld(p[0]) && sumVeld(p[1])) sumVeld(p[0]).value = sumVeld(p[1]).value;
        });
        var straat = sumVeld("rev-street2");
        if (straat) {
          straat.value = [sumWaarde("biz-street"), sumWaarde("biz-nr")].filter(Boolean).join(" ");
        }
        return;
      }

      if (e.target.closest("#review-business .rev__save")) {
        /* Een andere rechtsvorm betekent andere vragen, andere betrokkenen en
           andere stukken. Dan is bijwerken niet genoeg: de aanvraag begint
           opnieuw, zoals het venster ook aankondigt. */
        var vorm = sumVeld("biz-legal");
        var nieuweVorm = sumVeld("rev-type") ? sumVeld("rev-type").value.trim() : "";
        var anders = !!(vorm && nieuweVorm && nieuweVorm !== vorm.value);

        BIZ_PAREN.forEach(function (p) {
          if (sumVeld(p[0]) && sumVeld(p[1])) sumVeld(p[1]).value = sumVeld(p[0]).value.trim();
        });
        /* Straat en huisnummer staan in stap 1 apart; hier op één regel. */
        var heel = sumVeld("rev-street2") ? sumVeld("rev-street2").value.trim() : "";
        var deel = /^(.*?)\s+([0-9]\S*)$/.exec(heel);
        if (sumVeld("biz-street")) sumVeld("biz-street").value = deel ? deel[1] : heel;
        if (sumVeld("biz-nr")) sumVeld("biz-nr").value = deel ? deel[2] : "";

        if (anders) { herstartWiz(); return; }
        vulSamenvatting();
        zetSectieStand();
        /* De overeenkomst leest dezelfde gegevens. */
        document.dispatchEvent(new CustomEvent("wiz-bij"));
      }
    });

    /* Opnieuw beginnen: alles wat is ingevuld gaat eruit, behalve de zojuist
       gekozen rechtsvorm. De blokken die hun eigen gegevens bijhouden ruimen
       zichzelf op; daarvoor is het bericht. */
    function herstartWiz() {
      var wiz = document.getElementById("pay-wiz");
      if (!wiz) return;

      wiz.querySelectorAll("input, textarea").forEach(function (el) {
        if (el.type === "file" || el.type === "radio" || el.type === "checkbox") return;
        /* De rechtsvorm zelf blijft staan: daar begin je mee opnieuw. */
        el.value = "";
      });
      /* Aangeleverde stukken zijn van de vorige rechtsvorm. */
      wiz.querySelectorAll("[data-doc]").forEach(function (rij) {
        var stuk = rij.querySelector("[data-doc-file]");
        var naam = rij.querySelector("[data-doc-name]");
        var knop = rij.querySelector("[data-doc-upload]");
        if (stuk) { stuk.textContent = ""; stuk.hidden = true; }
        if (naam) { naam.textContent = ""; naam.hidden = true; }
        if (knop) {
          knop.className = "btn btn--ghost btn--sm";
          knop.removeAttribute("aria-label");
          knop.textContent = "Upload";
        }
      });

      document.dispatchEvent(new CustomEvent("wiz-herstart"));
      vulSamenvatting();
      zetSectieStand();
      document.dispatchEvent(new CustomEvent("wiz-ga", { detail: 1 }));
      showToast("Business type changed. Start the setup again.");
    }

    /* Het contract opnieuw opmaken zodra je het opent: er kan sinds de vorige
       stapwissel van alles gewijzigd zijn. */
    document.addEventListener("click", function (e) {
      if (e.target.closest('[data-dialog="agreement-dialog"]')) {
        document.dispatchEvent(new CustomEvent("wiz-bij"));
      }
    });

    /* De rechtsvorm bepaalt de rest van de aanvraag: welke betrokkenen er
       gevraagd worden, welke stukken erbij horen en of er een stap bij komt.
       Daarom eerst een bevestiging; pas daarna klapt het vak open. In de
       opvangfase, zodat de gewone potloodafhandeling niet voorgaat. */
    document.addEventListener("click", function (e) {
      var pen = e.target.closest("[data-type-pen]");
      if (!pen) return;
      e.preventDefault();
      e.stopPropagation();
      var venster = document.getElementById("type-dialog");
      if (venster) venster.hidden = false;
    }, true);

    document.addEventListener("click", function (e) {
      if (!e.target.closest("#type-go")) return;
      document.getElementById("type-dialog").hidden = true;
      var blok = document.getElementById("review-type");
      if (!blok) return;
      var keuze = document.getElementById("rev-type");
      var vorm = document.getElementById("biz-legal");
      if (keuze && vorm) keuze.value = vorm.value;
      blok.querySelector(".rev__read").hidden = true;
      blok.querySelector(".rev__form").hidden = false;
      if (keuze) keuze.focus();
    });
    document.addEventListener("wiz-stap", function () {
      vulSamenvatting();
      zetSectieStand();
    });
    document.addEventListener("upload-stand", zetSectieStand);
    vulSamenvatting();
    zetSectieStand();
  }
  /* ---- De overeenkomst in stap 6 -------------------------------------------
     De eerste alinea van het contract is geen vaste tekst: daar staat de zaak
     in zoals die in stap 1 is ingevuld, met de tekenbevoegde erbij. Zo leest
     de ondernemer zijn eigen gegevens terug voordat hij tekent. Wat je kiest
     bij Legitimatie bepaalt of er een achterkant bij hoort; een paspoort heeft
     er maar een. */
  var contract = document.querySelector(".contract");

  if (contract) {
    var tekenNaam = document.getElementById("sign-name");

    function waarde(id) {
      var el = document.getElementById(id);
      return el ? el.value.trim() : "";
    }

    /* De tekenbevoegde: bij een eenmanszaak de eigenaar uit stap 3, anders de
       eerste betrokkene uit de lijst. */
    function tekenbevoegde() {
      var enkel = document.querySelector('[data-people="single"]');
      if (enkel && enkel.dataset.off !== "ja") {
        return [waarde("rep-first"), waarde("rep-last")].filter(Boolean).join(" ");
      }
      var zelf = document.querySelector("[data-person-self]");
      return zelf ? (zelf.dataset.personName || "") : "";
    }

    /* Engels of Nederlands lezen. Beide versies gelden; dit bepaalt alleen wat
       er in beeld staat, dus er wordt niets opnieuw ingevuld. */
    document.addEventListener("click", function (e) {
      var knop = e.target.closest("[data-ct-kies]");
      if (!knop) return;
      var taal = knop.dataset.ctKies;
      contract.querySelectorAll("[data-ct-lang]").forEach(function (vak) {
        vak.hidden = vak.dataset.ctLang !== taal;
      });
      document.querySelectorAll("[data-ct-kies]").forEach(function (k) {
        var aan = k.dataset.ctKies === taal;
        k.classList.toggle("is-on", aan);
        k.setAttribute("aria-pressed", String(aan));
      });
      /* Het vel begint weer bovenaan, anders kijk je midden in de andere taal. */
      contract.scrollTop = 0;
    });

    /* De overeenkomst staat er twee keer, in het Engels en in het Nederlands.
       Beide versies gelden, dus ze krijgen allebei dezelfde gegevens; alleen de
       terugvaltekst verschilt per taal en staat in het blok zelf. */
    function zetTekst(kies, tekst, terug) {
      contract.querySelectorAll(kies).forEach(function (el) {
        if (tekst) { el.textContent = tekst; return; }
        /* Zonder gegevens weer de tekst die er in de HTML stond, zodat de
           Nederlandse versie geen Engelse plaatshouder laat zien. */
        if (el.dataset.ctTerug === undefined) el.dataset.ctTerug = el.textContent;
        el.textContent = el.dataset.ctTerug || terug;
      });
    }

    function vulContract() {
      var naam = waarde("biz-name");
      var stad = waarde("biz-city");
      var adres = [waarde("biz-street"), waarde("biz-nr")].filter(Boolean).join(" ");
      var teken = tekenbevoegde();

      zetTekst("[data-ct-name]", naam.toUpperCase(), "YOUR BUSINESS");
      zetTekst("[data-ct-city]", stad, "your city");
      /* Alleen straat en huisnummer: de plaats staat er vlak voor al, net als
         in de tekst van Pay.nl ("City, street + housenumber"). */
      zetTekst("[data-ct-address]", adres, "your business address");
      zetTekst("[data-ct-kvk]", waarde("biz-kvk"), "your Chamber of Commerce number");
      zetTekst("[data-ct-rep]", teken.toUpperCase(), "THE ACCOUNT REPRESENTATIVE");

      /* De naam staat vast zodra je er zelf iets anders neerzet. */
      if (tekenNaam && !tekenNaam.dataset.getypt) tekenNaam.value = teken;
    }

    if (tekenNaam) {
      tekenNaam.addEventListener("input", function () { this.dataset.getypt = "ja"; });
    }

    /* ---- Tekenen met een knop ---------------------------------------------
       Ondertekenen is een handeling, geen invulveld: je typt je naam en drukt
       op de knop. Wat je typte komt dan onder het contract te staan, met de
       datum van vandaag en de plaats uit stap 1 erbij. Ongedaan maken kan,
       zolang de aanvraag niet de deur uit is. */
    var tekenKnop = document.getElementById("sign-go");

    function vandaag() {
      var d = new Date();
      function twee(n) { return (n < 10 ? "0" : "") + n; }
      return twee(d.getDate()) + "-" + twee(d.getMonth() + 1) + "-" + d.getFullYear();
    }

    /* Waarom er nog niet getekend kan worden: het identiteitsbewijs ontbreekt,
       of de naam eronder. Dat staat op drie plekken, zodat je het ziet zonder
       het venster te openen: in de stand van de sectie, in de regel eronder en
       naast de knop in het venster zelf. */
    function tekenReden() {
      var rij = document.querySelector('[data-doc="identity"]');
      if (!rij || !stukInOrde(rij)) return "id";
      if (!tekenNaam.value.trim()) return "naam";
      return "";
    }

    function tekenMag() { return tekenReden() === ""; }

    function zetTekenKlaar() {
      /* Is er al getekend, dan valt er niets meer te melden. */
      if (!tekenKnop || tekenKnop.hidden) return;
      var reden = tekenReden();
      tekenKnop.disabled = !!reden;

      var uitleg = document.querySelector(".signbar__note");
      if (uitleg) {
        uitleg.hidden = !reden;
        if (reden === "id") {
          uitleg.innerHTML = 'You need to upload your identity document before you can sign. '
            + '<button class="link link--btn" type="button" data-ga-identity>Upload it now</button>';
        } else if (reden === "naam") {
          uitleg.textContent = "Fill in the name of the undersigned.";
        }
      }
      if (tekenStand) {
        tekenStand.textContent = reden === "id" ? "ID required" : "Not signed yet";
      }
      if (tekenRegel) {
        tekenRegel.textContent = reden === "id"
          ? "Upload your identity document first, at People involved"
          : "Read it and sign with your name";
      }
    }

    /* Vanuit het venster meteen naar het uploadvenster van het identiteits-
       bewijs: dat scheelt zoeken. */
    document.addEventListener("click", function (e) {
      if (!e.target.closest("[data-ga-identity]")) return;
      var venster = document.getElementById("agreement-dialog");
      if (venster) venster.hidden = true;
      var knop = document.querySelector('[data-doc="identity"] [data-doc-upload]');
      if (knop) knop.click();
    });

    if (tekenKnop) {
      var tekenVenster = document.getElementById("agreement-dialog");
      var tekenRegel = document.querySelector("[data-sign-meta]");
      var tekenOpen = document.getElementById("sign-open");
      var tekenStand = document.querySelector("[data-sign-state]");
      var merken = contract.querySelectorAll("[data-sign-side=\"merchant\"] [data-sign-mark]");

      /* Tekenen is eenmalig: terugdraaien kan niet, want dan is de
         handtekening niets meer waard. */
      function zetHandtekening(naam) {
        var datum = vandaag();
        merken.forEach(function (m) { m.textContent = naam; m.hidden = false; });
        zetTekst("[data-sign-name]", naam, "");
        zetTekst("[data-sign-date]", datum, "");
        zetTekst("[data-sign-place]", waarde("biz-city"), "");

        /* Het venster gaat dicht; de regel en de kop zeggen dat het stuk de
           deur uit is. */
        var zin = "Signed by " + naam + " on " + datum;
        tekenVenster.hidden = true;
        tekenStand.textContent = "Sent";
        tekenStand.className = "badge badge--active";
        tekenStand.setAttribute("data-sign-state", "");
        tekenRegel.textContent = zin;
        tekenOpen.textContent = "View";
        tekenKnop.hidden = true;
        /* In het venster blijft staan wie er wanneer tekende. */
        var uitleg = document.querySelector(".signbar__note");
        if (uitleg) {
          uitleg.textContent = zin + ".";
          uitleg.hidden = false;
        }
        tekenNaam.readOnly = true;
        /* De knop van de stap kijkt hier ook naar. */
        document.dispatchEvent(new CustomEvent("wiz-klaar"));
      }

      tekenKnop.addEventListener("click", function () {
        if (!tekenMag()) return;
        zetHandtekening(tekenNaam.value.trim());
        showToast("Agreement signed and sent");
      });

      /* De knop volgt de velden: de naam erboven en het identiteitsbewijs dat
         je bij de betrokkenen aanlevert. Dat bericht komt uit het uploadblok
         en uit het documentvenster. */
      tekenNaam.addEventListener("input", zetTekenKlaar);
      document.addEventListener("upload-stand", zetTekenKlaar);
      zetTekenKlaar();
    }

    /* Bijwerken zodra de wizard een stap laat zien: dan is stap 1 net langs
       geweest en klopt de alinea met wat er staat. */
    document.addEventListener("wiz-stap", vulContract);
    /* En zodra er elders iets is gewijzigd dat in het contract terugkomt. */
    document.addEventListener("wiz-bij", vulContract);

    /* Opnieuw beginnen: de handtekening hoort bij de vorige aanvraag. */
    document.addEventListener("wiz-herstart", function () {
      if (!tekenKnop) return;
      merken.forEach(function (m) { m.textContent = ""; m.hidden = true; });
      zetTekst("[data-sign-name]", "", "");
      zetTekst("[data-sign-date]", "", "");
      zetTekst("[data-sign-place]", "", "");
      tekenVenster.hidden = true;
      tekenKnop.hidden = false;
      tekenOpen.textContent = "Review and sign";
      tekenNaam.readOnly = false;
      tekenNaam.value = "";
      delete tekenNaam.dataset.getypt;
      tekenStand.textContent = "Not signed yet";
      tekenStand.className = "badge badge--pending";
      tekenStand.setAttribute("data-sign-state", "");
      zetTekenKlaar();
    });
    vulContract();

  }
  /* ---- Uitbetaalrekening in de onboarding ---------------------------------
     De velden blijven gewoon staan, ook als ze ingevuld zijn: er valt hier
     niets te bevestigen. Bij elke stapwissel schrijven we wat er staat door
     naar de samenvatting, zodat die klopt met wat je hebt ingevuld. */
  var bankVak = document.getElementById("bank-form");

  if (bankVak) {
    function bewaarBank() {
      var iban = document.getElementById("bank-iban").value.trim();
      var houder = document.getElementById("bank-holder").value.trim();
      var bic = document.getElementById("bank-bic").value.trim().toUpperCase();
      if (!iban || !houder) return false;
      /* In de samenvatting staat de BIC achter het IBAN, als hij is ingevuld. */
      document.querySelectorAll("[data-payout-iban]").forEach(function (el) {
        el.textContent = bic ? iban + " · " + bic : iban;
      });
      document.querySelectorAll("[data-payout-holder]").forEach(function (el) {
        el.textContent = houder;
      });
      return true;
    }

    /* In de samenvatting is dezelfde rekening te wijzigen. Het potlood vult
       de velden met wat er staat; opslaan schrijft het terug naar de stap en
       naar de regel erboven. */
    document.addEventListener("click", function (e) {
      var vak = document.getElementById("review-payout");
      if (!vak) return;
      var velden = [["rev-holder", "bank-holder"], ["rev-iban", "bank-iban"], ["rev-bic", "bank-bic"]];

      if (e.target.closest("#review-payout .rev__pen")) {
        velden.forEach(function (p) {
          document.getElementById(p[0]).value = document.getElementById(p[1]).value;
        });
        return;
      }
      if (e.target.closest("#review-payout .rev__save")) {
        velden.forEach(function (p) {
          document.getElementById(p[1]).value = document.getElementById(p[0]).value.trim();
        });
        bewaarBank();
      }
    });

    document.addEventListener("wiz-stap", bewaarBank);
  }

  /* ---- Zakelijke gegevens bij de algemene instellingen --------------------
     Dezelfde gegevens als in de betaalaanvraag, maar dan waar je ze zoekt als
     je ze wilt nakijken of wijzigen. De aanvraag blijft de bron: dit venster
     leest die velden bij het openen uit en schrijft ze bij Save terug. */
  (function () {
    var rij = document.getElementById("biz-row");
    var venster = document.getElementById("bizdetails-dialog");
    if (!rij || !venster) return;

    function veld(id) { return document.getElementById(id); }
    function lees(id) { var el = veld(id); return el ? el.value.trim() : ""; }
    function schrijf(id, tekst) { var el = veld(id); if (el) el.value = tekst; }

    /* Links het venster, rechts de aanvraag. Het adres van de zaak staat daar
       als straat en huisnummer apart; hier op een regel, zoals je het schrijft. */
    var PAREN = [
      ["bd-legal", "biz-legal"], ["bd-first", "rep-first"], ["bd-last", "rep-last"],
      ["bd-dd", "rep-dd"], ["bd-mm", "rep-mm"], ["bd-yyyy", "rep-yyyy"],
      ["bd-mail", "rep-mail"], ["bd-dial", "rep-dial"], ["bd-phone", "rep-phone"],
      ["bd-rep-street", "rep-street"], ["bd-rep-zip", "rep-zip"], ["bd-rep-city", "rep-city"],
      ["bd-bsn", "rep-bsn"], ["bd-name", "biz-name"], ["bd-kvk", "biz-kvk"],
      ["bd-vat", "biz-vat"], ["bd-zip", "biz-zip"], ["bd-city", "biz-city"]
    ];

    function zaakAdres() {
      var straat = [lees("biz-street"), lees("biz-nr")].filter(Boolean).join(" ");
      return [straat, lees("biz-city"), lees("biz-zip"), "Netherlands"].filter(Boolean).join(", ");
    }

    /* De regel vat samen wat er bekend is: de naam uit het handelsregister, en
       daaronder de rechtsvorm met het adres. Is er nog niets, dan wijst hij de
       weg naar de betaalpagina in plaats van een lege regel te tonen. */
    function zetRij() {
      var naam = lees("biz-name");
      var vorm = lees("biz-legal");
      var adres = zaakAdres();
      var titel = rij.querySelector("[data-biz-row-name]");
      var onder = rij.querySelector("[data-biz-row-meta]");
      if (!naam) {
        titel.textContent = "Not provided yet";
        onder.textContent = "Complete your payment setup to add your business details";
        return;
      }
      titel.textContent = naam;
      onder.textContent = [vorm, adres].filter(Boolean).join(" · ");
    }

    /* Het uittreksel ligt bij de aanvraag; hier staat alleen of het er is. */
    function zetStuk() {
      var regel = venster.querySelector("[data-bd-doc]");
      var stuk = document.querySelector('[data-doc="business"] [data-doc-file]');
      if (!regel) return;
      regel.textContent = (stuk && !stuk.hidden && stuk.textContent)
        ? stuk.textContent
        : "Not uploaded yet";
    }

    document.addEventListener("click", function (e) {
      if (e.target.closest('[data-dialog="bizdetails-dialog"]')) {
        PAREN.forEach(function (p) { schrijf(p[0], lees(p[1])); });
        schrijf("bd-street", [lees("biz-street"), lees("biz-nr")].filter(Boolean).join(" "));
        zetStuk();
        return;
      }

      if (!e.target.closest("#bd-save")) return;
      PAREN.forEach(function (p) { if (veld(p[1])) veld(p[1]).value = lees(p[0]); });
      /* Straat en huisnummer weer uit elkaar: het laatste woord dat met een
         cijfer begint is het nummer, de rest de straat. */
      var heel = lees("bd-street");
      var deel = /^(.*?)\s+([0-9]\S*)$/.exec(heel);
      schrijf("biz-street", deel ? deel[1] : heel);
      schrijf("biz-nr", deel ? deel[2] : "");

      zetRij();
      venster.hidden = true;
      /* De samenvatting van de aanvraag en de overeenkomst lezen dezelfde
         velden; die mogen niet achterlopen. */
      document.dispatchEvent(new CustomEvent("wiz-bij"));
      showToast("Business details saved");
    });

    /* De aanvraag kan de gegevens ook wijzigen; dan klopt de regel weer. */
    document.addEventListener("wiz-bij", zetRij);
    document.addEventListener("upload-stand", zetStuk);
    zetRij();
  })();

  /* ---- Setup-guide en de cijfers op het dashboard -------------------------
     De gids klapt open en dicht aan zijn kop en vouwt zichzelf op zodra alle
     stappen af zijn; dan komt er ook een kruisje om hem weg te doen. De
     grafiek erboven staat er vanaf de eerste dag, zodat het dashboard niet
     van vorm verandert als de gids klaar is.

     De periodekiezer op de titelregel bepaalt wat je ziet. Opbouw en gedrag
     komen van het dashboard van de producteigenaar, zodat beide op dezelfde
     manier werken. */
  (function () {
    var gids = document.getElementById("setup-guide");
    var kaart = document.getElementById("dash-chart");
    var dpick = document.getElementById("dash-range");
    if (!gids || !kaart || !dpick) return;

    var kopGids = gids.querySelector(".guide__head");
    var teller = gids.querySelector("[data-guide-count]");
    var sluit = gids.querySelector("[data-guide-close]");

    function zetGids() {
      var stappen = gids.querySelectorAll(".step");
      var af = gids.querySelectorAll(".step__dot--done").length;
      teller.textContent = af + " of " + stappen.length + " tasks completed";
      var ring = gids.querySelector(".tasks__ring");
      if (ring) ring.style.setProperty("--af", (stappen.length ? af / stappen.length * 100 : 0) + "%");
      var klaar = af === stappen.length && stappen.length > 0;
      /* Weggooien kan pas als de gids af is; daarvoor heb je hem nog nodig. */
      if (sluit) sluit.hidden = !klaar;
      /* Alleen bij het afronden zelf dichtklappen; daarna mag je hem weer
         openzetten zonder dat hij terugspringt. */
      if (klaar && gids.dataset.klaar !== "ja") {
        zetOpen(false);
        gids.dataset.klaar = "ja";
      }
    }

    function zetOpen(open) {
      kopGids.setAttribute("aria-expanded", String(open));
      gids.classList.toggle("is-dicht", !open);
    }

    kopGids.addEventListener("click", function () {
      zetOpen(kopGids.getAttribute("aria-expanded") !== "true");
    });

    /* Weg met de gids: hij is af en hoeft niet de rest van het jaar op het
       dashboard te blijven staan. */
    if (sluit) {
      sluit.addEventListener("click", function () {
        gids.hidden = true;
        showToast("Setup guide dismissed");
      });
    }

    /* In het echt vinkt een stap zichzelf af zodra je hem hebt gedaan. Hier
       zet je hem met het bolletje aan en uit, zodat je kunt laten zien wat er
       met het dashboard gebeurt als de gids af is. */
    gids.addEventListener("click", function (e) {
      var dot = e.target.closest(".step__dot");
      if (!dot) return;
      var af = dot.classList.toggle("step__dot--done");
      dot.innerHTML = af ? '<svg class="icon"><use href="#i-check"/></svg>' : "";
      if (af) {
        var stap = dot.closest(".step");
        stap.classList.remove("is-open");
        var titel = stap.querySelector(".step__title");
        if (titel) titel.setAttribute("aria-expanded", "false");
      }
      zetGids();
    });

    /* ---- Dagen en datums -------------------------------------------------- */
    var DAG = 86400000;
    var MAAND = ["January", "February", "March", "April", "May", "June",
                 "July", "August", "September", "October", "November", "December"];
    var MAANDKORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
                     "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    var WEEKDAG = ["S", "M", "T", "W", "T", "F", "S"];
    /* Dezelfde dag als in de rest van het prototype, zodat de cijfers hier
       kloppen met wat er elders staat. */
    var VANDAAG = PROTO_VANDAAG;

    function plusDagen(d, n) {
      return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
    }
    function zelfdeDag(a, b) {
      return a && b && a.getFullYear() === b.getFullYear() &&
             a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
    }
    function datumTekst(d) {
      return MAANDKORT[d.getMonth()] + " " + d.getDate() + ", " + d.getFullYear();
    }
    function bereikTekst(van, tot) {
      if (zelfdeDag(van, tot)) return datumTekst(van);
      var zelfdeJaar = van.getFullYear() === tot.getFullYear();
      return MAANDKORT[van.getMonth()] + " " + van.getDate() +
             (zelfdeJaar ? "" : ", " + van.getFullYear()) + "–" +
             MAANDKORT[tot.getMonth()] + " " + tot.getDate() + ", " + tot.getFullYear();
    }

    function getal(n) { return Math.round(n).toLocaleString("nl-NL"); }
    function bedrag(n, centen) {
      return "€ " + n.toLocaleString("nl-NL",
        { minimumFractionDigits: centen ? 2 : 0, maximumFractionDigits: centen ? 2 : 0 });
    }

    /* Een maandtotaal over de dagen verdelen zonder dat er iets wegvalt: eerst
       naar beneden afronden, de rest naar de zwaarste dagen. */
    function verdeel(gewichten, totaal) {
      var som = gewichten.reduce(function (a, b) { return a + b; }, 0);
      var uit = gewichten.map(function (g) { return Math.floor(totaal * g / som); });
      var rest = totaal - uit.reduce(function (a, b) { return a + b; }, 0);
      var volgorde = gewichten.map(function (g, i) { return i; })
                              .sort(function (a, b) { return gewichten[b] - gewichten[a]; });
      for (var r = 0; r < rest; r++) uit[volgorde[r % uit.length]]++;
      return uit;
    }

    /* Bestellingen volgen de week: vrijdag en zaterdag zijn de drukke avonden,
       zondag is de rustigste. */
    var DRUKTE = [0.60, 0.85, 0.85, 0.90, 1.00, 1.35, 1.45];   /* zo t/m za */

    /* ---- Cijfers per dag, per maand uitgerekend en onthouden --------------
       De reeks geeft per maand het aantal bestellingen en de omzet; welke dag
       hoeveel bijdraagt weet dit prototype niet, dus de weekdrukte staat
       daarvoor in de plaats. */
    var lijn = kaart.querySelector(".line[data-series]");
    var reeks = JSON.parse(lijn.dataset.series);
    var eersteDag = new Date(Number(reeks[0][0].slice(0, 4)), Number(reeks[0][0].slice(5, 7)) - 1, 1);
    var laatsteDag = VANDAAG;
    var soort = "revenue";
    var onthouden = {};

    function maandCijfers(jaar, mnd) {
      var sleutel = jaar + "-" + mnd;
      if (onthouden[sleutel]) return onthouden[sleutel];

      var iso = jaar + "-" + (mnd < 10 ? "0" : "") + mnd;
      var rij = null;
      for (var i = 0; i < reeks.length; i++) if (reeks[i][0] === iso) { rij = reeks[i]; break; }

      var dagen = new Date(jaar, mnd, 0).getDate();
      var leeg = [];
      for (var d = 0; d < dagen; d++) leeg.push(0);
      if (!rij) return (onthouden[sleutel] = { orders: leeg, omzet: leeg.slice() });

      var gew = [];
      for (var dag = 1; dag <= dagen; dag++) {
        /* Een kleine golf bovenop de weekdrukte, zodat twee zaterdagen niet
           precies gelijk zijn. Vast per datum, dus elke keer hetzelfde. De
           cyclus is dertien dagen en geen zeven: anders zijn twee opeenvolgende
           weken tot op de cent gelijk en staat er overal nul procent. */
        var golf = (((dag * 11 + mnd * 17 + jaar) % 13) - 6) * 0.03;
        gew.push(DRUKTE[new Date(jaar, mnd - 1, dag).getDay()] * (1 + golf));
      }
      return (onthouden[sleutel] = {
        orders: verdeel(gew, rij[1]),
        omzet: verdeel(gew, rij[2])
      });
    }

    function dagCijfers(d) {
      var c = maandCijfers(d.getFullYear(), d.getMonth() + 1);
      var i = d.getDate() - 1;
      return { orders: c.orders[i] || 0, omzet: c.omzet[i] || 0 };
    }

    function waardeVan(c) {
      return soort === "orders" ? c.orders : c.omzet;
    }

    function totaal(van, tot) {
      var o = 0, r = 0;
      for (var d = new Date(van); d <= tot; d = plusDagen(d, 1)) {
        var c = dagCijfers(d);
        o += c.orders; r += c.omzet;
      }
      return soort === "orders" ? o : r;
    }

    function alsTekst(v) {
      return soort === "orders" ? getal(v) : bedrag(v);
    }

    /* ---- Van een bereik naar punten --------------------------------------
       Tot 62 dagen een punt per dag; daarboven per maand, met alleen de dagen
       die binnen het bereik vallen. */
    /* Een dag duurt geen dag in de grafiek maar vierentwintig punten: dan zie
       je de lunch en het avondeten in plaats van een lijn tussen twee punten.
       Wanneer er wat binnenkomt weet dit prototype niet, dus deze verdeling
       staat daarvoor in de plaats: dicht tot elf uur, een boog rond de lunch
       en een hogere rond het avondeten. */
    var UURDRUKTE = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
                     0.35, 0.90, 0.80, 0.40, 0.25, 0.35, 0.90,
                     1.60, 1.80, 1.40, 0.90, 0.50, 0.20];

    /* Elke dag heeft zijn eigen avond: de ene keer loopt het om zeven uur vol,
       de andere keer pas om negen. Zonder die variatie liggen de dag en de dag
       waarmee je vergelijkt in de grafiek bijna op elkaar, en dan lijkt het
       nergens op. Twee golven van verschillende lengte, vast per datum, dus
       elke keer hetzelfde beeld. De gesloten uren blijven nul. */
    /* Een dag bestaat uit twee drukke momenten: de lunch en het avondeten.
       Waar ze liggen, hoe hoog ze komen en hoe lang ze duren verschilt per dag,
       en dát maakt twee dagen van elkaar te onderscheiden — een percentage op
       dezelfde vorm levert twee lijnen op die over elkaar heen lopen. Vast per
       datum, dus elke keer hetzelfde beeld; de uren dat de zaak dicht is
       blijven nul. */
    function uurGewichten(dag) {
      var zaad = dag.getFullYear() * 10000 + (dag.getMonth() + 1) * 100 + dag.getDate();
      function wiebel(n, breedte) { return breedte * Math.sin(zaad * n); }

      var lunchUur   = 12.8 + wiebel(0.71, 1.0);
      var lunchHoog  = 0.85 + wiebel(1.13, 0.55);
      var lunchBreed = 1.30 + wiebel(0.47, 0.5);

      var dinerUur   = 19.3 + wiebel(0.29, 1.6);
      var dinerHoog  = 1.65 + wiebel(0.83, 0.55);
      var dinerBreed = 1.90 + wiebel(1.51, 0.7);

      /* Een drukte-moment loopt op en weer af; een klok is daar de simpelste
         vorm voor die geen hoeken oplevert. */
      function heuvel(u, mid, hoog, breed) {
        var t = (u - mid) / breed;
        return hoog * Math.exp(-0.5 * t * t);
      }

      return UURDRUKTE.map(function (basis, u) {
        if (!basis) return 0;
        /* De bodem is geen nul: ook buiten de spits komt er af en toe iets
           binnen, en een uur met nul bestellingen hoort niet bij een zaak die
           open is. */
        return Math.max(0.22, 0.28
          + heuvel(u, lunchUur, lunchHoog, lunchBreed)
          + heuvel(u, dinerUur, dinerHoog, dinerBreed));
      });
    }

    function uurPunten(dag) {
      var c = dagCijfers(dag);
      var gew = uurGewichten(dag);
      var orders = verdeel(gew, c.orders);
      var omzet = verdeel(gew, c.omzet);
      return gew.map(function (g, u) {
        var tijd = (u < 10 ? "0" : "") + u + ":00";
        return { label: tijd, kort: tijd, orders: orders[u], omzet: omzet[u] };
      });
    }

    function punten(van, tot) {
      if (zelfdeDag(van, tot)) return uurPunten(van);
      var uit = [], perMaand = Math.round((tot - van) / DAG) > 62;
      var lopend = null;
      /* Loopt het bereik over een maandgrens, dan zegt "4" onder de as niets;
         dan hoort de maand erbij. */
      var meerMaanden = van.getMonth() !== tot.getMonth() || van.getFullYear() !== tot.getFullYear();

      for (var d = new Date(van); d <= tot; d = plusDagen(d, 1)) {
        var c = dagCijfers(d);
        if (!perMaand) {
          /* Wat nog moet gebeuren heeft geen cijfer. Het punt blijft wel in
             de rij staan: de as hoort de hele maand te tonen, anders zie je
             niet hoeveel er nog voor je ligt. */
          var komt = d > VANDAAG;
          uit.push({
            label: d.getDate() + " " + MAANDKORT[d.getMonth()],
            kort: meerMaanden ? d.getDate() + " " + MAANDKORT[d.getMonth()] : String(d.getDate()),
            orders: komt ? 0 : c.orders, omzet: komt ? 0 : c.omzet,
            komt: komt
          });
          continue;
        }
        var sleutel = d.getFullYear() + "-" + d.getMonth();
        if (!lopend || lopend.sleutel !== sleutel) {
          lopend = {
            sleutel: sleutel,
            label: MAANDKORT[d.getMonth()] + " " + d.getFullYear(),
            kort: MAANDKORT[d.getMonth()],
            orders: 0, omzet: 0
          };
          uit.push(lopend);
        }
        lopend.orders += c.orders;
        lopend.omzet += c.omzet;
      }
      return uit;
    }

    /* Een ronde bovenkant voor de as. Er staan drie lijnen boven nul, dus de
       bovenkant moet door drie deelbaar zijn: anders lees je 1.333 en 667 in
       plaats van 1.200 en 600. */
    function asMax(top) {
      if (top <= 0) return 3;
      var derde = top / 3;
      var macht = Math.pow(10, Math.floor(Math.log(derde) / Math.LN10));
      return Math.ceil(derde / macht) * macht * 3;
    }

    /* Hoe de getoonde reeks heet; die staat al op de actieve tab. */
    function metriekNaam() {
      var tab = tabs.querySelector('.metric[data-metric="' + soort + '"] .metric__label');
      return tab ? tab.textContent : "";
    }

    /* Een regel in de tooltip: een stip in de kleur van de lijn, de datum en
       het bedrag. */
    function tipRegel(welke, wanneer, wat) {
      var rij = document.createElement("span");
      rij.className = "tip__rij";
      var stip = document.createElement("span");
      stip.className = "chart__dot" + (welke === "cmp" ? " chart__dot--cmp" : "");
      var tekst = document.createElement("span");
      tekst.className = "tip__wanneer";
      tekst.textContent = wanneer;
      var waarde = document.createElement("b");
      waarde.className = "tip__wat";
      waarde.textContent = wat;
      rij.appendChild(stip);
      rij.appendChild(tekst);
      rij.appendChild(waarde);
      return rij;
    }

    /* ---- Tekenen ---------------------------------------------------------- */
    function teken(rij, vergRij) {
      var n = rij.length;
      if (!n) return;

      var top = rij.reduce(function (m, p) { return Math.max(m, waardeVan(p)); }, 0);
      /* De as moet allebei de lijnen aankunnen, anders loopt de vergelijking
         boven de bovenste rasterlijn uit. */
      if (vergRij) top = vergRij.reduce(function (m, p) { return Math.max(m, waardeVan(p)); }, top);
      var max = asMax(top);
      var x = function (i) { return n < 2 ? 50 : i * 100 / (n - 1); };
      var y = function (v) { return 100 - v / max * 100; };

      /* Dagen die nog moeten komen staan op nul, en de lijn loopt er over de
         bodem doorheen. Niet afkappen: een lijn die in de lucht ophoudt leest
         als een storing, terwijl dit gewoon is wat er tot nu toe staat. Een
         dag zonder bestellingen ziet er precies zo uit, en dat klopt ook. */
      var eind = n - 1;
      while (eind > 0 && rij[eind].komt) eind--;

      var d = rij.map(function (p, i) {
        return (i ? "L" : "M") + x(i).toFixed(2) + "," + y(waardeVan(p)).toFixed(2);
      }).join(" ");

      lijn.querySelector(".line__stroke").setAttribute("d", d);
      lijn.querySelector(".line__area").setAttribute("d", d + " L100,100 L0,100 Z");

      /* De vergelijking loopt over dezelfde breedte, ook als die periode meer
         of minder dagen telt: het gaat om het verloop, niet om de datums. */
      var cmpPad = lijn.querySelector(".line__cmp");
      if (vergRij && vergRij.length > 1) {
        var m = vergRij.length;
        cmpPad.setAttribute("d", vergRij.map(function (p, i) {
          return (i ? "L" : "M") + (i * 100 / (m - 1)).toFixed(2) + "," + y(waardeVan(p)).toFixed(2);
        }).join(" "));
        cmpPad.removeAttribute("hidden");
      } else {
        cmpPad.setAttribute("hidden", "");
      }

      /* De as hoort bij de getoonde lijn: bij bestellingen staan er andere
         getallen dan bij omzet. */
      var raster = lijn.parentNode.querySelectorAll(".chart__grid span");
      [max, max * 2 / 3, max / 3, 0].forEach(function (v, i) {
        if (raster[i]) raster[i].setAttribute("data-v", alsTekst(v));
      });

      var pts = lijn.querySelector(".line__pts");
      var as = lijn.querySelector(".line__x");
      pts.innerHTML = "";
      as.innerHTML = "";

      /* Hoogstens zes labels onder de as; dertig dagnamen naast elkaar wordt
         een grijze streep. De laatste krijgt altijd zijn naam. */
      var stap = Math.ceil(n / 6);

      rij.forEach(function (p, i) {
        /* Vlak bij de randen wordt de tooltip aan die kant vastgezet, anders
           steekt hij buiten de kaart uit. */
        var px = x(i);

        var li = document.createElement("li");
        li.className = "lpt" + (i === eind ? " lpt--last" : "") +
                       (px <= 12 ? " lpt--links" : "") + (px >= 88 ? " lpt--rechts" : "");
        li.style.setProperty("--x", px.toFixed(2) + "%");
        li.style.setProperty("--y", y(waardeVan(p)).toFixed(2) + "%");
        li.tabIndex = 0;

        var tip = document.createElement("span");
        tip.className = "cbar__tip";
        var kop = document.createElement("b");
        kop.textContent = metriekNaam();
        tip.appendChild(kop);
        tip.appendChild(tipRegel("", p.label, alsTekst(waardeVan(p))));

        if (vergRij && vergRij.length) {
          /* De vergelijking kan meer of minder punten tellen; we pakken het
             punt dat op dezelfde plek in die periode valt. */
          var j = n < 2 ? 0 : Math.round(i * (vergRij.length - 1) / (n - 1));
          var q = vergRij[j];
          if (q) tip.appendChild(tipRegel("cmp", q.label, alsTekst(waardeVan(q))));
        } else {
          /* Zonder vergelijking is er ruimte voor wat er achter het getal zit. */
          var onder = document.createElement("span");
          onder.className = "tip__onder";
          onder.textContent = soort === "orders" ? bedrag(p.omzet)
                            : getal(p.orders) + " orders";
          tip.appendChild(onder);
        }
        li.appendChild(tip);
        pts.appendChild(li);

        var label = document.createElement("li");
        /* Modulo vanaf achteren, zodat het laatste label er altijd staat. */
        if ((n - 1 - i) % stap === 0) label.textContent = p.kort;
        as.appendChild(label);
      });

      /* De schatting hierboven werkt op de plek van het punt, maar hoe breed
         een tooltip wordt hangt van zijn tekst af. Even narekenen dus, zolang
         de kaart in beeld staat. */
      var kr = kaart.getBoundingClientRect();
      if (kr.width) {
        pts.querySelectorAll(".lpt").forEach(function (li) {
          var t = li.querySelector(".cbar__tip").getBoundingClientRect();
          if (t.right > kr.right - 4) li.classList.add("lpt--rechts");
          else if (t.left < kr.left + 4) li.classList.add("lpt--links");
        });
      }
    }

    /* Een bolletje met de periode erachter, onder de as. */
    function legenda(welke, tekst) {
      var vak = document.createElement("span");
      vak.className = "chart__leg";
      var stip = document.createElement("span");
      stip.className = "chart__dot" + (welke === "cmp" ? " chart__dot--cmp" : "");
      stip.setAttribute("aria-hidden", "true");
      var woord = document.createElement("span");
      woord.textContent = tekst;
      vak.appendChild(stip);
      vak.appendChild(woord);
      return vak;
    }

    /* ---- Alles bijwerken voor het gekozen bereik -------------------------- */
    var bereik = { van: VANDAAG, tot: VANDAAG };
    var tabs = kaart.querySelector(".metrics");

    /* Waartegen de cijfers worden afgezet: niets, de vorige even lange periode,
       of een zelfgekozen bereik. */
    /* Het dashboard begint met de vergelijking aan: zonder iets ernaast zegt
       een omzet van vandaag nog niets. */
    var vergSoort = "week";
    var vergEigen = { van: null, tot: null };

    function vergBereik() {
      if (vergSoort === "none") return null;
      if (vergSoort === "custom") {
        return (vergEigen.van && vergEigen.tot) ? vergEigen : null;
      }
      /* Dezelfde periode een week eerder. Op het dashboard gaat het over
         vandaag, en een dinsdag vergelijk je met een dinsdag: de vorige dag
         zegt weinig als de week een vast ritme heeft. */
      if (vergSoort === "week") {
        return { van: plusDagen(bereik.van, -7), tot: plusDagen(bereik.tot, -7) };
      }
      /* Een maand vergelijk je met de maand ervoor, niet met de dertig dagen
         die er toevallig voor lagen: dan loopt de helft van september tegen
         de helft van september op en zegt het verschil niets. Even breed
         als deze maand, want een kortere februari mag de lijn niet rekken. */
      if (vergSoort === "maand") {
        var eerste = new Date(bereik.van.getFullYear(), bereik.van.getMonth() - 1, 1);
        var breed = Math.round((bereik.tot - bereik.van) / DAG) + 1;
        var inVorige = new Date(eerste.getFullYear(), eerste.getMonth() + 1, 0).getDate();
        return { van: eerste, tot: plusDagen(eerste, Math.min(breed, inVorige) - 1) };
      }
      var lengte = Math.round((bereik.tot - bereik.van) / DAG) + 1;
      var tot = plusDagen(bereik.van, -1);
      return { van: plusDagen(tot, -(lengte - 1)), tot: tot };
    }

    function toon() {
      var verg = vergBereik();

      /* Loopt het bereik door tot na vandaag, dan telt alleen wat geweest is:
         anders zou een maand die net begonnen is tegenvallen omdat hij nog
         niet voorbij is. De vergelijking krijgt even veel dagen mee, zodat de
         eerste vijftien van deze maand tegen de eerste vijftien van de vorige
         staan en niet tegen een hele maand. */
      var tot = bereik.tot > VANDAAG ? VANDAAG : bereik.tot;
      var vergTot = verg ? verg.tot : null;
      if (verg && tot < bereik.tot) {
        var gehad = Math.round((tot - bereik.van) / DAG);
        vergTot = plusDagen(verg.van, gehad);
        if (vergTot > verg.tot) vergTot = verg.tot;
      }

      /* Alle drie de tabs bijwerken, niet alleen de actieve: ze staan naast
         elkaar en horen alle drie bij dezelfde periode. */
      var bewaard = soort;

      /* Het aantal bestellingen hoort bij het bedrag erboven, dus het wordt
         los uitgerekend: de grafiek eronder gaat alleen over de omzet. */
      var dagTeller = tabs.querySelector("[data-dag-orders]");
      if (dagTeller) {
        soort = "orders";
        var aantal = totaal(bereik.van, tot);
        dagTeller.textContent = getal(aantal) + (aantal === 1 ? " order" : " orders");
        soort = bewaard;
      }

      tabs.querySelectorAll(".metric").forEach(function (knop) {
        soort = knop.dataset.metric;
        var nu = totaal(bereik.van, tot);
        knop.querySelector(".metric__value").textContent = alsTekst(nu);

        var pil = knop.querySelector(".delta");
        /* Zonder vergelijking valt er niets te zeggen over stijgen of dalen. */
        if (!verg) {
          pil.hidden = true;
        } else {
          var toen = totaal(verg.van, vergTot);
          var pct = toen ? (nu / toen - 1) * 100 : 0;
          var omhoog = pct >= 0;
          pil.hidden = false;
          pil.className = "delta " + (omhoog ? "delta--up" : "delta--down");
          pil.innerHTML = '<svg class="icon delta__icon" aria-hidden="true"><use href="#i-arrow-' +
                          (omhoog ? "up" : "down") + '"/></svg>' +
                          Math.abs(pct).toFixed(1).replace(".", ",") + "%";
        }

        var actief = soort === bewaard;
        knop.classList.toggle("is-active", actief);
        knop.setAttribute("aria-pressed", String(actief));
      });
      soort = bewaard;

      teken(punten(bereik.van, bereik.tot), verg ? punten(verg.van, verg.tot) : null);
      dpick.querySelector(".dpick__label").textContent = knopTekst();

      /* Onder de as staat welke dagen je ziet; de knop bovenaan zegt vaak
         alleen "Last 30 days", en dan weet je nog niet wélke dertig. Wordt er
         vergeleken, dan staat die periode er met zijn eigen stip naast. */
      var onderaan = kaart.querySelector(".chart__range");
      onderaan.innerHTML = "";
      onderaan.appendChild(legenda("", bereikTekst(bereik.van, bereik.tot)));
      if (verg) onderaan.appendChild(legenda("cmp", bereikTekst(verg.van, verg.tot)));
    }

    tabs.addEventListener("click", function (e) {
      var knop = e.target.closest(".metric[data-metric]");
      if (!knop) return;
      soort = knop.dataset.metric;
      toon();
    });

    /* ====================================================================
       Periodekiezer
       ==================================================================== */
    var knop = dpick.querySelector(".dpick__btn");
    var paneel = dpick.querySelector(".dpick__panel");
    var vanVeld = dpick.querySelector("#dpick-from");
    var totVeld = dpick.querySelector("#dpick-to");
    var samenvat = dpick.querySelector(".dpick__sum");
    var native = dpick.querySelector("#dpick-quick");
    var cals = dpick.querySelectorAll(".dpick__cal");

    /* Wat er in het paneel staat zolang je nog niet op Apply hebt gedrukt. */
    var kies = { van: bereik.van, tot: bereik.tot, snel: "today" };
    var toon1 = new Date(VANDAAG.getFullYear(), VANDAAG.getMonth() - 1, 1);
    var mqSmal = window.matchMedia("(max-width: 900px)");

    /* Waar de kalender op uitkomt na een keuze: de einddatum moet in beeld
       staan. Op een telefoon is er een maand zichtbaar, dus dat is de maand
       van die datum zelf; naast elkaar staan er twee, en dan hoort de
       einddatum rechts, met de aanloop ernaast. */
    function naarMaandVan(datum) {
      toon1 = mqSmal.matches
        ? new Date(datum.getFullYear(), datum.getMonth(), 1)
        : new Date(datum.getFullYear(), datum.getMonth() - 1, 1);
    }

    /* De snelkeuzes. Elke rekent zijn eigen bereik uit, zodat er nergens een
       tweede lijst met datums hoeft te bestaan. */
    var SNEL = {
      today:     { naam: "Today",           maak: function () { return [VANDAAG, VANDAAG]; } },
      yesterday: { naam: "Yesterday",       maak: function () { var d = plusDagen(VANDAAG, -1); return [d, d]; } },
      "7d":      { naam: "Last 7 days",     maak: function () { return [plusDagen(VANDAAG, -6), VANDAAG]; } },
      "30d":     { naam: "Last 30 days",    maak: function () { return [plusDagen(VANDAAG, -29), VANDAAG]; } },
      "90d":     { naam: "Last 90 days",    maak: function () { return [plusDagen(VANDAAG, -89), VANDAAG]; } },
      "12m":     { naam: "Last 12 months",  maak: function () {
                     return [new Date(VANDAAG.getFullYear() - 1, VANDAAG.getMonth(), VANDAAG.getDate() + 1), VANDAAG]; } },
      wtd:       { naam: "Week to date",    maak: function () { return [plusDagen(VANDAAG, -VANDAAG.getDay()), VANDAAG]; } },
      mtd:       { naam: "Month to date",   maak: function () {
                     return [new Date(VANDAAG.getFullYear(), VANDAAG.getMonth(), 1), VANDAAG]; } },
      /* Deze maand is de hele maand, ook het stuk dat nog moet komen: je
         kijkt naar hoe de maand loopt, en dan hoort te zien hoeveel er nog
         voor je ligt. De lijn stopt vanzelf bij vandaag. */
      maand:     { naam: "This month",      maak: function () {
                     return [new Date(VANDAAG.getFullYear(), VANDAAG.getMonth(), 1),
                             new Date(VANDAAG.getFullYear(), VANDAAG.getMonth() + 1, 0)]; } },
      qtd:       { naam: "Quarter to date", maak: function () {
                     return [new Date(VANDAAG.getFullYear(), Math.floor(VANDAAG.getMonth() / 3) * 3, 1), VANDAAG]; } },
      ytd:       { naam: "Year to date",    maak: function () { return [new Date(VANDAAG.getFullYear(), 0, 1), VANDAAG]; } },
      custom:    { naam: "Custom", maak: null }
    };

    function knopTekst() {
      var p = SNEL[kies.snel];
      return p && kies.snel !== "custom" ? p.naam : bereikTekst(bereik.van, bereik.tot);
    }

    function tekenKalender(vak, eersteVanMaand, sel) {
      sel = sel || kies;
      var jaar = eersteVanMaand.getFullYear(), mnd = eersteVanMaand.getMonth();
      var kop = document.createElement("p");
      kop.className = "dcal__head";
      kop.textContent = MAAND[mnd] + " " + jaar;

      var raster = document.createElement("div");
      raster.className = "dcal__grid";
      WEEKDAG.forEach(function (w) {
        var cel = document.createElement("span");
        cel.className = "dcal__wd";
        cel.textContent = w;
        raster.appendChild(cel);
      });

      var start = new Date(jaar, mnd, 1).getDay();
      for (var leeg = 0; leeg < start; leeg++) raster.appendChild(document.createElement("span"));

      var dagen = new Date(jaar, mnd + 1, 0).getDate();
      for (var d = 1; d <= dagen; d++) {
        var datum = new Date(jaar, mnd, d);
        var b = document.createElement("button");
        b.type = "button";
        b.className = "dcal__day";
        b.textContent = String(d);
        b.dataset.datum = jaar + "-" + (mnd + 1) + "-" + d;

        if (datum > laatsteDag || datum < eersteDag) b.disabled = true;
        if (sel.van && sel.tot && datum > sel.van && datum < sel.tot) b.classList.add("is-in");
        if (sel.van && zelfdeDag(datum, sel.van)) b.classList.add("is-end");
        if (sel.tot && zelfdeDag(datum, sel.tot)) b.classList.add("is-end");
        raster.appendChild(b);
      }

      vak.innerHTML = "";
      vak.appendChild(kop);
      vak.appendChild(raster);
    }

    function vulPaneel() {
      tekenKalender(cals[0], toon1);
      tekenKalender(cals[1], new Date(toon1.getFullYear(), toon1.getMonth() + 1, 1));
      vanVeld.value = kies.van ? datumTekst(kies.van) : "";
      totVeld.value = kies.tot ? datumTekst(kies.tot) : "";
      var compleet = !!(kies.van && kies.tot);
      samenvat.textContent = compleet ? bereikTekst(kies.van, kies.tot) : "Pick an end date";
      /* Zolang er geen einddatum staat valt er niets toe te passen. */
      paneel.querySelector('[data-dpick="apply"]').disabled = !compleet;

      dpick.querySelectorAll(".dpick__preset").forEach(function (p) {
        p.classList.toggle("is-active", p.dataset.preset === kies.snel);
      });
      native.value = kies.snel;
    }

    function zetSnel(sleutel) {
      var p = SNEL[sleutel];
      if (!p || !p.maak) { kies.snel = "custom"; vulPaneel(); return; }
      var r = p.maak();
      kies.van = r[0] < eersteDag ? eersteDag : r[0];
      kies.tot = r[1];
      kies.snel = sleutel;
      naarMaandVan(kies.tot);
      vulPaneel();
    }

    function openPaneel(open) {
      paneel.hidden = !open;
      knop.setAttribute("aria-expanded", String(open));
      dpick.classList.toggle("is-open", open);
      if (open) {
        kies = { van: bereik.van, tot: bereik.tot, snel: kies.snel };
        naarMaandVan(bereik.tot);
        vulPaneel();
      }
    }

    knop.addEventListener("click", function () { openPaneel(paneel.hidden); });

    /* De snelkeuze boven de grafiek. Hij zet dezelfde periode als het paneel,
       dus hij gaat door dezelfde functie heen; wat je daar kiest zet de tab
       weer uit, want anders zou er een periode aanstaan die er niet is. */
    var snelTabs = kaart.querySelector(".chart__tabs");

    /* De gekozen periode komt in het midden te staan, zodat je ziet wat er
       links en rechts van staat in plaats van tegen een rand aan te kijken. */
    function centreerTab(tab) {
      if (!tab || snelTabs.scrollWidth <= snelTabs.clientWidth) return;
      var doel = tab.offsetLeft - (snelTabs.clientWidth - tab.offsetWidth) / 2;
      var uiterste = snelTabs.scrollWidth - snelTabs.clientWidth;
      snelTabs.scrollLeft = Math.max(0, Math.min(doel, uiterste));
    }

    function zetSnelTabs(sleutel) {
      if (!snelTabs) return;
      var gekozen = null;
      snelTabs.querySelectorAll(".tab").forEach(function (t) {
        var aan = t.dataset.snel === sleutel;
        t.classList.toggle("is-active", aan);
        if (aan) gekozen = t;
      });
      centreerTab(gekozen);
    }

    if (snelTabs) {
      snelTabs.addEventListener("click", function (e) {
        var tab = e.target.closest(".tab");
        if (!tab) return;
        zetSnel(tab.dataset.snel);
        bereik = { van: kies.van, tot: kies.tot };
        /* Een dag of een week zet je naast dezelfde dag of week ervoor; een
           maand naast de maand ervoor. */
        vergSoort = tab.dataset.snel === "maand" ? "maand" : "week";
        zetSnelTabs(tab.dataset.snel);
        toon();
        /* De aandacht blijft op de tab die je koos, maar zonder dat de browser
           hem naar de rand schuift: het midden is juist waar hij hoort. */
        tab.focus({ preventScroll: true });
      });
    }

    /* Het dashboard toont geen kiezers, dus hoort de grafiek daar weer over
       vandaag te gaan. Een preset aanklikken zet de keuze alleen klaar in het
       paneel; hier gaat hij meteen in. */
    document.addEventListener("grafiek-vandaag", function () {
      zetSnel("today");
      bereik = { van: kies.van, tot: kies.tot };
      zetSnelTabs("today");
      toon();
    });

    paneel.addEventListener("click", function (e) {
      var preset = e.target.closest(".dpick__preset");
      if (preset) { zetSnel(preset.dataset.preset); return; }

      var nav = e.target.closest(".dpick__nav");
      if (nav) {
        toon1 = new Date(toon1.getFullYear(), toon1.getMonth() + Number(nav.dataset.nav), 1);
        vulPaneel();
        return;
      }

      var dag = e.target.closest(".dcal__day");
      if (dag && !dag.disabled) {
        var deel = dag.dataset.datum.split("-");
        var datum = new Date(Number(deel[0]), Number(deel[1]) - 1, Number(deel[2]));
        /* Eerste tik zet het begin, tweede het einde. Tik je vóór het begin,
           dan wordt dat het nieuwe begin; dat is wat je bedoelde. */
        if (!kies.van || kies.tot) { kies.van = datum; kies.tot = null; }
        else if (datum < kies.van) { kies.van = datum; }
        else { kies.tot = datum; }
        kies.snel = "custom";
        vulPaneel();
        return;
      }

      var actie = e.target.closest("[data-dpick]");
      if (!actie) return;
      if (actie.dataset.dpick === "apply" && kies.van && kies.tot) {
        bereik = { van: kies.van, tot: kies.tot };
        zetSnelTabs(kies.snel);
        toon();
      }
      openPaneel(false);
    });

    native.addEventListener("change", function () { zetSnel(native.value); });

    /* Draaien van het toestel wisselt tussen een en twee kalenders; dan klopt
       het beginpunt niet meer. */
    mqSmal.addEventListener("change", function () {
      if (paneel.hidden) return;
      naarMaandVan(kies.tot || kies.van);
      vulPaneel();
    });

    /* Ergens anders klikken sluit het paneel, en het donkere vlak hoort daarbij.
       Dat vlak is een ::before van de kiezer zelf, dus een klik erop landt op
       .dpick; vandaar dat we naar het paneel en de knop kijken en niet naar de
       kiezer als geheel. */
    document.addEventListener("click", function (e) {
      if (paneel.hidden) return;
      if (paneel.contains(e.target) || knop.contains(e.target)) return;
      openPaneel(false);
    });

    /* Escape sluit eerst dit paneel; anders gaat meteen de hele overlay dicht
       terwijl je alleen de kalender wilde wegklikken. */
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !paneel.hidden) {
        e.stopPropagation();
        openPaneel(false);
        knop.focus();
      }
    }, true);

    /* ====================================================================
       Vergelijkingskiezer
       ==================================================================== */
    var cmp = document.getElementById("dash-compare");
    if (cmp) {
      var cmpKnop = cmp.querySelector(".cmp__btn");
      var cmpPaneel = cmp.querySelector(".cmp__panel");
      var cmpLijst = cmp.querySelector(".cmp__list");
      var cmpKal = cmp.querySelector(".cmp__cal");
      var cmpLabel = cmp.querySelector(".cmp__label");
      var cmpVan = cmp.querySelector("#cmp-from");
      var cmpTot = cmp.querySelector("#cmp-to");
      var cmpSom = cmpKal.querySelector(".dpick__sum");
      var cmpVak = cmp.querySelector("[data-cmp-cal]");
      var cmpKies = { van: null, tot: null };
      var cmpMaand = new Date(VANDAAG.getFullYear(), VANDAAG.getMonth(), 1);
      var CMP_NAAM = { none: "No comparison", prev: "Previous period",
                       week: "Same day last week", maand: "Previous month",
                       custom: "Custom" };

      /* Terug op het dashboard: daar is vergelijken met vorige week de stand,
         en de knop moet dat ook zeggen als je hem op Analytics weer ziet. */
      document.addEventListener("grafiek-vandaag", function () {
        vergSoort = "week";
        cmpZetLabel();
        toon();
      });

      function cmpVul() {
        tekenKalender(cmpVak, cmpMaand, cmpKies);
        cmpVan.value = cmpKies.van ? datumTekst(cmpKies.van) : "";
        cmpTot.value = cmpKies.tot ? datumTekst(cmpKies.tot) : "";
        var compleet = !!(cmpKies.van && cmpKies.tot);
        cmpSom.textContent = compleet ? bereikTekst(cmpKies.van, cmpKies.tot) : "Pick an end date";
        cmpKal.querySelector('[data-cmp-actie="apply"]').disabled = !compleet;
      }

      function cmpZetLabel() {
        cmpLabel.textContent = vergSoort === "custom" && vergEigen.van && vergEigen.tot
          ? bereikTekst(vergEigen.van, vergEigen.tot)
          : CMP_NAAM[vergSoort];
        cmp.querySelectorAll("[data-cmp]").forEach(function (i) {
          i.classList.toggle("is-active", i.dataset.cmp === vergSoort);
        });
      }

      /* Het paneel heeft twee gezichten: de lijst, en de kalender achter
         Custom. Opengaan begint altijd bij de lijst. */
      function cmpOpen(open, bijKalender) {
        cmpPaneel.hidden = !open;
        cmpKnop.setAttribute("aria-expanded", String(open));
        cmp.classList.toggle("is-open", open);
        cmpLijst.hidden = !!bijKalender;
        cmpKal.hidden = !bijKalender;
        if (open && bijKalender) {
          cmpKies = { van: vergEigen.van, tot: vergEigen.tot };
          if (cmpKies.tot) cmpMaand = new Date(cmpKies.tot.getFullYear(), cmpKies.tot.getMonth(), 1);
          cmpVul();
        }
      }

      cmpKnop.addEventListener("click", function () { cmpOpen(cmpPaneel.hidden, false); });

      cmpPaneel.addEventListener("click", function (e) {
        var keuze = e.target.closest("[data-cmp]");
        if (keuze) {
          if (keuze.dataset.cmp === "custom") { cmpOpen(true, true); return; }
          vergSoort = keuze.dataset.cmp;
          cmpZetLabel();
          cmpOpen(false, false);
          toon();
          return;
        }

        if (e.target.closest("[data-cmp-terug]")) { cmpOpen(true, false); return; }

        var nav = e.target.closest("[data-cmp-nav]");
        if (nav) {
          cmpMaand = new Date(cmpMaand.getFullYear(), cmpMaand.getMonth() + Number(nav.dataset.cmpNav), 1);
          cmpVul();
          return;
        }

        var dag = e.target.closest(".dcal__day");
        if (dag && !dag.disabled) {
          var deel = dag.dataset.datum.split("-");
          var datum = new Date(Number(deel[0]), Number(deel[1]) - 1, Number(deel[2]));
          if (!cmpKies.van || cmpKies.tot) { cmpKies.van = datum; cmpKies.tot = null; }
          else if (datum < cmpKies.van) { cmpKies.van = datum; }
          else { cmpKies.tot = datum; }
          cmpVul();
          return;
        }

        var actie = e.target.closest("[data-cmp-actie]");
        if (!actie) return;
        if (actie.dataset.cmpActie === "apply" && cmpKies.van && cmpKies.tot) {
          vergEigen = { van: cmpKies.van, tot: cmpKies.tot };
          vergSoort = "custom";
          cmpZetLabel();
          toon();
        }
        cmpOpen(false, false);
      });

      document.addEventListener("click", function (e) {
        if (cmpPaneel.hidden) return;
        if (cmpPaneel.contains(e.target) || cmpKnop.contains(e.target)) return;
        cmpOpen(false, false);
      });

      document.addEventListener("keydown", function (e) {
        if (e.key === "Escape" && !cmpPaneel.hidden) {
          e.stopPropagation();
          cmpOpen(false, false);
          cmpKnop.focus();
        }
      }, true);

      cmpZetLabel();
      /* De kaart verhuist tussen dashboard en Analytics, en daar kiest de
         tab waarmee vergeleken wordt. Komt de kiezer weer in beeld, dan
         moet hij zeggen wat er werkelijk staat. */
      document.addEventListener("chart-herteken", cmpZetLabel);
    }

    /* De breedte van de kaart bepaalt waar de tooltips passen. */
    window.addEventListener("resize", function () { toon(); });
    /* De kaart wordt tussen het dashboard en de statistiekenpagina verplaatst;
       daarna moet hij opnieuw tekenen, net als bij een resize. */
    document.addEventListener("chart-herteken", function () { toon(); });

    /* Alles af, om te laten zien hoe het dashboard er daarna uitziet. */
    var klaarVlag = new URLSearchParams(location.search).get("guide") ||
                    new URLSearchParams(location.hash.slice(1)).get("guide");
    if (klaarVlag === "done") {
      gids.querySelectorAll(".step").forEach(function (stap) {
        var dot = stap.querySelector(".step__dot");
        dot.classList.add("step__dot--done");
        if (!dot.querySelector(".icon")) {
          dot.innerHTML = '<svg class="icon"><use href="#i-check"/></svg>';
        }
        stap.classList.remove("is-open");
        var titel = stap.querySelector(".step__title");
        if (titel) titel.setAttribute("aria-expanded", "false");
      });
    }

    zetSnel("today");
    bereik = { van: kies.van, tot: kies.tot };
    toon();
    zetGids();
  })();

  /* ---- Een gerecht bewerken ----------------------------------------------
     Je komt hier door op een regel in de menukaart te klikken. Naam en
     omschrijving staan per taal apart; het teken naast een taal zegt dat daar
     nog niets staat. Wat je typt blijft per taal bewaard zolang je op de
     pagina bent. */
  (function () {
    var vak = document.querySelector('[data-view="product-edit"]');
    if (!vak) return;

    var titelVeld = vak.querySelector("#pe-title");
    var omschrijving = vak.querySelector("#pe-desc");
    var fout = vak.querySelector("#pe-title-error");
    var categorie = vak.querySelector("#pe-cat");
    var stand = document.getElementById("pe-status");
    /* Hetzelfde veld, maar in de pagina: op een telefoon is dat het veld dat
       je ziet. */
    var standSmal = document.getElementById("pe-status-smal");
    var merk = document.getElementById("page-badge");

    var taal = "en";
    var tekst = { en: { titel: "", uitleg: "" }, nl: { titel: "", uitleg: "" } };

    function zetFout() {
      fout.hidden = !!titelVeld.value.trim();
      titelVeld.classList.toggle("input--error", !titelVeld.value.trim());
    }

    /* Bij het openen van een ander gerecht staat er nog niets in de velden; dan
       zou bewaren juist overschrijven wat er net is klaargezet. */
    function toonTaal(nieuw, vers) {
      if (!vers) tekst[taal] = { titel: titelVeld.value, uitleg: omschrijving.value };
      taal = nieuw;
      titelVeld.value = tekst[taal].titel;
      omschrijving.value = tekst[taal].uitleg;
      vak.querySelectorAll("[data-lang]").forEach(function (knop) {
        var aan = knop.dataset.lang === taal;
        knop.classList.toggle("is-active", aan);
        knop.setAttribute("aria-pressed", String(aan));
      });
      zetFout();
    }

    /* Zonder keuzegroepen geen lege lijst met een knop erboven, maar een
       regel om er een toe te voegen op de plek van de lijst. */
    var keuzeLijst = document.getElementById("pe-choices");
    function zetKeuzeLeeg() {
      var leeg = !keuzeLijst.querySelector(".row");
      keuzeLijst.hidden = leeg;
      document.getElementById("pe-choices-empty").hidden = !leeg;
      document.getElementById("pe-choices-head-add").hidden = leeg;
    }
    zetKeuzeLeeg();

    /* Allergenen. Het venster opent met wat er nu staat. Niets aanvinken
       betekent geen allergenen: dat is de standaard, dus daar is geen apart
       vinkje voor nodig, en Bevestigen kan altijd. */
    var allVenster = document.getElementById("allergen-dialog");
    var allVinken = allVenster.querySelectorAll("#allergen-list input");
    var allKnop = document.getElementById("allergen-save");
    var allRegel = document.getElementById("pe-allergens");
    var allGekozen = [];
    var allNiets = false;

    function openAllergenen() {
      allVinken.forEach(function (v) { v.checked = allGekozen.indexOf(v.value) !== -1; });
      allVenster.hidden = false;
    }

    allKnop.addEventListener("click", function () {
      allGekozen = [].filter.call(allVinken, function (v) { return v.checked; }).map(function (v) { return v.value; });
      allNiets = !allGekozen.length;
      /* In de regel de korte naam: "Milk", niet de hele wettekst. */
      allRegel.textContent = allNiets ? "No allergens"
        : allGekozen.map(function (n) { return n.replace(/ and products thereof.*$/, ""); }).join(", ");
      allVenster.hidden = true;
      showToast("Allergens saved");
    });

    /* Het venster met de keuzegroepen. Elke keer opnieuw opgebouwd uit de
       keuzekaart, zodat een groep die daar net is hernoemd of bijgekomen
       hier ook zo staat. */
    var kiezer = document.getElementById("cpick-dialog");
    var kiesLijst = document.getElementById("cpick-list");
    var kiesKnop = document.getElementById("cpick-save");

    function openKeuzeKiezer() {
      var al = [].map.call(keuzeLijst.querySelectorAll(".row__title"), function (t) { return t.textContent; });
      kiesLijst.textContent = "";
      document.querySelectorAll('[data-view="choices"] .group').forEach(function (groep) {
        var naam = groep.querySelector(".group__name").textContent;
        var aantal = groep.querySelectorAll(".prod").length;
        var erbij = al.indexOf(naam) !== -1;
        var regel = document.createElement("label");
        regel.className = "pick" + (erbij ? " pick--al" : "");
        regel.innerHTML = '<input type="checkbox" /><span class="pick__name"></span><span class="pick__meta"></span>';
        var vink = regel.querySelector("input");
        vink.value = naam;
        vink.checked = erbij;
        vink.disabled = erbij;
        regel.querySelector(".pick__name").textContent = naam;
        regel.querySelector(".pick__meta").textContent = erbij ? "Added" : aantal + (aantal === 1 ? " choice" : " choices");
        kiesLijst.appendChild(regel);
      });
      zetKiesKnop();
      kiezer.hidden = false;
    }

    /* De knop telt mee, zodat je ziet hoeveel er bijkomen. */
    function zetKiesKnop() {
      var n = kiesLijst.querySelectorAll("input:checked:not(:disabled)").length;
      kiesKnop.disabled = n === 0;
      kiesKnop.textContent = n > 1 ? "Add " + n : "Add";
    }
    kiesLijst.addEventListener("change", zetKiesKnop);

    kiesKnop.addEventListener("click", function () {
      var nieuw = [].map.call(kiesLijst.querySelectorAll("input:checked:not(:disabled)"), function (v) { return v.value; });
      nieuw.forEach(function (naam) {
        var rij = document.createElement("div");
        rij.className = "row row--static";
        rij.innerHTML = '<span class="prod__handle" aria-hidden="true"><svg class="icon"><use href="#i-drag"/></svg></span>' +
          '<span class="row__title"></span>' +
          '<button class="icon-btn row__del" type="button" data-choice-remove><svg class="icon" aria-hidden="true"><use href="#i-trash"/></svg></button>';
        rij.querySelector(".row__title").textContent = naam;
        rij.querySelector(".row__del").setAttribute("aria-label", "Remove " + naam);
        keuzeLijst.appendChild(rij);
      });
      zetKeuzeLeeg();
      kiezer.hidden = true;
      showToast(nieuw.length === 1 ? nieuw[0] + " added" : nieuw.length + " choice groups added");
    });

    vak.addEventListener("click", function (e) {
      var knop = e.target.closest("[data-lang]");
      if (knop) { toonTaal(knop.dataset.lang); return; }

      var weg = e.target.closest("[data-choice-remove]");
      if (weg) {
        var rij = weg.closest(".row");
        var naam = rij.querySelector(".row__title").textContent;
        rij.remove();
        zetKeuzeLeeg();
        showToast(naam + " removed");
        return;
      }

      if (e.target.closest("[data-choice-add]")) { openKeuzeKiezer(); return; }
      if (e.target.closest("[data-allergens]")) { openAllergenen(); }
    });

    titelVeld.addEventListener("input", function () {
      tekst[taal].titel = titelVeld.value;
      zetFout();
    });
    omschrijving.addEventListener("input", function () { tekst[taal].uitleg = omschrijving.value; });

    /* Bewaren zet de gekozen foto ook in de lijst, of haalt hem daar weg. */
    var fotoVak = document.getElementById("pe-image");
    var openRij = null;
    document.getElementById("pe-save").addEventListener("click", function () {
      if (!openRij) return;
      var duim = openRij.querySelector(".prod__thumb");
      var foto = fotoVak.querySelector(".drop__beeld");
      if (foto.hidden) {
        duim.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-image"/></svg>';
        return;
      }
      var img = document.createElement("img");
      img.alt = "";
      img.src = foto.querySelector("img").src;
      img.dataset.naam = foto.querySelector(".drop__name").textContent;
      duim.textContent = "";
      duim.appendChild(img);
    });

    /* Vanaf de menukaart: de regel die je aanklikt bepaalt wat er in staat. */
    document.addEventListener("click", function (e) {
      var rij = e.target.closest('[data-view="products"] .prod');
      /* De greep is om te slepen, niet om te openen; en een keuze of een
         categorie heeft geen scherm om te openen. */
      if (!rij || e.target.closest(".prod__handle")) return;

      var naam = rij.querySelector(".prod__name").textContent.trim();
      var badge = rij.querySelector(".badge");
      var groep = rij.closest(".group");
      /* De foto komt uit de regel in de lijst; heeft die er geen, dan begint
         het vak leeg. */
      openRij = rij;
      var duim = rij.querySelector(".prod__thumb img");
      if (duim) fotoVak.querySelector(".drop__beeld img").src = duim.src;
      else fotoVak.querySelector(".drop__beeld img").removeAttribute("src");
      fotoVak.querySelector(".drop__name").textContent = duim ? duim.dataset.naam || "" : "";
      fotoVak.querySelector(".drop__beeld").hidden = !duim;
      fotoVak.querySelector(".drop__empty").hidden = !!duim;
      fotoVak.classList.toggle("drop--filled", !!duim);
      fotoVak.querySelector("input[type='file']").value = "";

      tekst = {
        en: { titel: naam, uitleg: "Steamed semi-skimmed milk mixed with a chocolate sauce, topped with a sweet preparation based on milk with white chocolate and pistachio." },
        nl: { titel: "", uitleg: "" }
      };
      taal = "en";
      if (groep) {
        var kop = groep.querySelector(".group__name").textContent.trim();
        [].slice.call(categorie.options).forEach(function (o) {
          if (o.textContent.trim() === kop) categorie.value = o.value || o.textContent;
        });
      }
      if (badge) {
        standBewaard = badge.textContent.trim();
        zetStand(standBewaard);
      }
      openPageSub("product-edit", naam);
      toonTaal("en", true);
    });

    /* De stand staat op drie plekken: twee keuzevelden en het merk naast de
       naam. Eén plek beslist wat ze alle drie tonen. */
    function zetStand(waarde) {
      if (stand) stand.value = waarde;
      if (standSmal) standSmal.value = waarde;
      if (!merk) return;
      merk.textContent = waarde;
      merk.className = "badge page-head__badge badge--" + standVan(waarde);
      merk.hidden = false;
    }

    /* De stand staat in de kop, buiten het formulier met zijn eigen knoppen.
       Wijzigen vraagt daarom via de balk in de header om bewaren; terug op de
       bewaarde stand valt er niets meer te bewaren. */
    var standBewaard = "Active";

    [stand, standSmal].forEach(function (veld) {
      if (!veld) return;
      veld.addEventListener("change", function () {
        zetStand(veld.value);
        if (veld.value === standBewaard) hideSavebar();
        else markUnsaved("Product status");
      });
    });

    /* Bewaren legt de nieuwe stand vast, weggooien zet hem terug. Alleen op
       deze pagina: de balk is van iedereen. */
    savebar.addEventListener("click", function (e) {
      var actie = e.target.closest("[data-save]");
      if (!actie || vak.hidden) return;
      if (actie.dataset.save === "save") standBewaard = (stand || standSmal).value;
      else zetStand(standBewaard);
    });

    /* Weg van de pagina zonder te bewaren: hetzelfde als weggooien. */
    document.addEventListener("gerecht-weg", function () {
      if ((stand || standSmal).value === standBewaard) return;
      zetStand(standBewaard);
      hideSavebar();
    });

    /* ---- Dupliceren en verwijderen ----------------------------------------
       Duplicate maakt nog niets aan: het opent dezelfde pagina met alles van
       het origineel erin, de naam met (copy) erachter en de stand op Draft,
       zodat een kopie niet ongemerkt live gaat. Pas Save zet hem in de lijst,
       direct onder het origineel. Verwijderen vraagt eerst of het zeker is;
       bij een kopie die nog niet bewaard is valt er niets te verwijderen, dan
       gaat hij gewoon weg. */
    var kopieVan = null;
    var bewaarKnop = document.getElementById("pe-save");
    var wegVenster = document.getElementById("proddel-dialog");

    /* Het aantal in de kop van een categorie telt de regels zelf. */
    function telGroep(groep) {
      var teller = groep && groep.querySelector(".group__count");
      if (!teller) return;
      var n = groep.querySelectorAll(".prod").length;
      teller.textContent = n + (n === 1 ? " product" : " products");
      teller.dataset.vast = teller.textContent;
    }

    document.addEventListener("click", function (e) {
      if (e.target.closest('[data-view="products"] .prod')) kopieVan = null;

      if (e.target.closest("[data-prod-dup]")) {
        /* Een kopie van een kopie die nog niet bestaat zou (copy) (copy)
           worden; eerst bewaren. */
        if (kopieVan) { showToast("Save this copy first"); return; }
        if (nieuwGerecht) { showToast("Save this product first"); return; }
        var bron = openRij;
        if (!bron) return;
        var naam = titelVeld.value.trim() || bron.querySelector(".prod__name").textContent.trim();
        tekst[taal] = { titel: titelVeld.value, uitleg: omschrijving.value };
        tekst.en.titel = naam + " (copy)";
        if (tekst.nl.titel) tekst.nl.titel += " (kopie)";
        kopieVan = bron;
        openRij = null;
        standBewaard = "Draft";
        zetStand("Draft");
        hideSavebar();
        openPageSub("product-edit", tekst.en.titel);
        toonTaal(taal, true);
        showToast("Copy of " + naam + ". Save to add it to your menu.");
        return;
      }

      if (e.target.closest("[data-prod-del]")) {
        if (kopieVan) {
          kopieVan = null;
          backToList();
          showToast("Copy discarded");
          return;
        }
        if (nieuwGerecht) {
          nieuwGerecht = false;
          backToList();
          showToast("Product discarded");
          return;
        }
        if (!openRij) return;
        document.getElementById("proddel-lead").textContent =
          openRij.querySelector(".prod__name").textContent.trim() +
          " will be removed from your menu and your online store. This can’t be undone.";
        wegVenster.hidden = false;
      }
    });

    document.getElementById("proddel-go").addEventListener("click", function () {
      if (!openRij) return;
      var naam = openRij.querySelector(".prod__name").textContent.trim();
      var groep = openRij.closest(".group");
      var vast = bewaardeVolgorde.get(openRij.parentElement);
      if (vast && vast.indexOf(openRij) !== -1) vast.splice(vast.indexOf(openRij), 1);
      openRij.remove();
      openRij = null;
      telGroep(groep);
      wegVenster.hidden = true;
      backToList();
      showToast(naam + " deleted");
    });

    /* Bewaren van een kopie: een nieuwe regel onder het origineel, met de
       naam, de stand en de foto uit het formulier. De melding zegt dat hij
       erbij is gekomen in plaats van alleen dat er bewaard is. */
    bewaarKnop.addEventListener("click", function () {
      if (!kopieVan) { bewaarKnop.dataset.created = "Product saved"; return; }
      var naam = (taal === "en" ? titelVeld.value : tekst.en.titel).trim() || "Untitled product";
      var rij = kopieVan.cloneNode(true);
      rij.querySelector(".prod__name").textContent = naam;
      var kopieStand = standVan((stand || standSmal).value);
      var badge = rij.querySelector(".badge");
      badge.className = "badge badge--" + kopieStand;
      badge.textContent = STANDNAAM[kopieStand];
      var foto = fotoVak.querySelector(".drop__beeld");
      var duim = rij.querySelector(".prod__thumb");
      if (foto.hidden) duim.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-image"/></svg>';
      else {
        var img = document.createElement("img");
        img.alt = "";
        img.src = foto.querySelector("img").src;
        img.dataset.naam = foto.querySelector(".drop__name").textContent;
        duim.textContent = "";
        duim.appendChild(img);
      }
      var lijst = kopieVan.parentElement;
      lijst.insertBefore(rij, kopieVan.nextSibling);
      var vast = bewaardeVolgorde.get(lijst);
      if (vast) vast.splice(vast.indexOf(kopieVan) + 1, 0, rij);
      telGroep(kopieVan.closest(".group"));
      kopieVan = null;
      bewaarKnop.dataset.created = naam + " added to your menu";
    });

    /* ---- Een nieuw gerecht -------------------------------------------------
       Add product opent dezelfde pagina, maar leeg en op Draft: een nieuw
       gerecht gaat niet live voordat je dat zelf zegt. Pas Save zet hem in
       de lijst, onderaan de categorie die je kiest; zonder naam kan dat
       niet. */
    var nieuwGerecht = false;
    var prijsVelden = [document.getElementById("pe-price-delivery"), document.getElementById("pe-price-takeaway")];

    function maakLeeg() {
      kopieVan = null;
      openRij = null;
      nieuwGerecht = true;
      tekst = { en: { titel: "", uitleg: "" }, nl: { titel: "", uitleg: "" } };
      taal = "en";
      categorie.value = "";
      fotoVak.querySelector(".drop__beeld").hidden = true;
      fotoVak.querySelector(".drop__beeld img").removeAttribute("src");
      fotoVak.querySelector(".drop__empty").hidden = false;
      fotoVak.classList.remove("drop--filled");
      fotoVak.querySelector("input[type='file']").value = "";
      prijsVelden.forEach(function (v) { v.value = ""; v.placeholder = "0,00"; });
      ["pe-tax", "pe-deposit"].forEach(function (id) { document.getElementById(id).selectedIndex = 0; });
      keuzeLijst.querySelectorAll(".row").forEach(function (r) { r.remove(); });
      zetKeuzeLeeg();
      allGekozen = [];
      allNiets = false;
      allRegel.textContent = "Select allergens";
      standBewaard = "Draft";
      zetStand("Draft");
      hideSavebar();
      openPageSub("product-edit", "Add product");
      toonTaal("en", true);
      /* Een leeg veld is hier het begin, geen fout. */
      fout.hidden = true;
      titelVeld.classList.remove("input--error");
    }

    document.getElementById("page-action").addEventListener("click", function () {
      if (!document.querySelector('[data-view="products"]').hidden) maakLeeg();
    });
    categorie.addEventListener("change", function () { categorie.classList.remove("input--error"); });
    /* Een bestaand gerecht openen sluit de nieuwe stand af; prijzen die leeg
       stonden krijgen weer wat dit voorbeeld bij elk gerecht laat zien. */
    document.addEventListener("click", function (e) {
      if (!e.target.closest('[data-view="products"] .prod') || e.target.closest(".prod__handle")) return;
      nieuwGerecht = false;
      prijsVelden.forEach(function (v) { if (!v.value) v.value = "9,55"; });
    });

    bewaarKnop.addEventListener("click", function (e) {
      if (!nieuwGerecht) return;
      var naam = (taal === "en" ? titelVeld.value : tekst.en.titel).trim();
      if (!naam) {
        /* Zonder naam geen gerecht: de melding staat bij het veld, en de
           pagina blijft open. */
        if (taal !== "en") toonTaal("en");
        zetFout();
        titelVeld.focus();
        e.stopPropagation();
        return;
      }
      /* Zonder categorie weet de lijst niet waar hij hoort. */
      if (!categorie.value) {
        categorie.classList.add("input--error");
        categorie.focus();
        showToast("Choose a category");
        e.stopPropagation();
        return;
      }
      var nieuwStand = standVan((stand || standSmal).value);
      var rij = document.createElement("li");
      rij.className = "prod";
      rij.innerHTML = '<span class="prod__handle"><svg class="icon" aria-hidden="true"><use href="#i-drag"/></svg></span>' +
        '<span class="prod__thumb"><svg class="icon" aria-hidden="true"><use href="#i-image"/></svg></span>' +
        '<span class="prod__name"></span>' +
        '<span class="badge badge--' + nieuwStand + '">' + STANDNAAM[nieuwStand] + "</span>";
      rij.querySelector(".prod__name").textContent = naam;
      var foto = fotoVak.querySelector(".drop__beeld");
      if (!foto.hidden) {
        var img = document.createElement("img");
        img.alt = "";
        img.src = foto.querySelector("img").src;
        img.dataset.naam = foto.querySelector(".drop__name").textContent;
        var duim = rij.querySelector(".prod__thumb");
        duim.textContent = "";
        duim.appendChild(img);
      }
      /* De categorie uit het formulier bepaalt de groep in de lijst. */
      var kies = categorie.value;
      var groep = [].filter.call(document.querySelectorAll('[data-view="products"] .group'), function (g) {
        var kop = g.querySelector(".group__name");
        return kop && kop.textContent.trim() === kies;
      })[0] || document.querySelector('[data-view="products"] .group');
      var lijst = groep.querySelector(".group__list");
      lijst.appendChild(rij);
      var vast = bewaardeVolgorde.get(lijst);
      if (vast) vast.push(rij);
      telGroep(groep);
      nieuwGerecht = false;
      bewaarKnop.dataset.created = naam + " added to your menu";
    });
  })();

  /* ========================================================================
     WIP — pagina's die nog op hun ontwerp wachten
     Dit staat achteraan omdat het de pagina ook meteen opent, en daarvoor
     moeten de menuknoppen al luisteren.
     ======================================================================== */
  (function () {
    var namen = Object.keys(WIP);
    if (!namen.length) return;

    function bouwVak() {
      var kaart = document.createElement("div");
      kaart.className = "card card--empty wip";

      var teken = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      teken.setAttribute("class", "empty__icon");
      teken.setAttribute("aria-hidden", "true");
      teken.setAttribute("viewBox", "0 0 24 24");
      teken.setAttribute("fill", "none");
      teken.setAttribute("stroke", "currentColor");
      teken.setAttribute("stroke-linecap", "round");
      teken.setAttribute("stroke-linejoin", "round");
      /* Een kader met de indeling er nog maar half in. */
      [
        "M5.4 4.2h13.2a2.2 2.2 0 0 1 2.2 2.2v11.2a2.2 2.2 0 0 1-2.2 2.2H5.4a2.2 2.2 0 0 1-2.2-2.2V6.4a2.2 2.2 0 0 1 2.2-2.2z",
        "M3.2 9.3h17.6",
        "M9.1 9.3v10.5"
      ].forEach(function (d) {
        var pad = document.createElementNS("http://www.w3.org/2000/svg", "path");
        pad.setAttribute("d", d);
        teken.appendChild(pad);
      });
      [["M12.4 13h5.1"], ["M12.4 16.3h3.1"]].forEach(function (p) {
        var pad = document.createElementNS("http://www.w3.org/2000/svg", "path");
        pad.setAttribute("d", p[0]);
        pad.setAttribute("stroke-dasharray", "2.2 2.2");
        teken.appendChild(pad);
      });

      var kop = document.createElement("h2");
      kop.className = "card__title";
      kop.textContent = "Under construction";

      var regel = document.createElement("p");
      regel.className = "wip__note";
      regel.textContent = "This page hasn’t been designed yet. It will appear here once it has.";

      kaart.appendChild(teken);
      kaart.appendChild(kop);
      kaart.appendChild(regel);
      return kaart;
    }

    namen.forEach(function (naam) {
      var view = document.querySelector('[data-view="' + naam + '"]');
      if (!view) return;
      view.dataset.wip = "";
      view.appendChild(bouwVak());
    });

    /* Erheen, zodat de link meteen op de goede pagina uitkomt. Een subpagina
       zit in een dichtgeklapte groep; die gaat alleen open als je de ouder
       aanklikt, dus hier zetten we hem zelf open. */
    var knop = document.querySelector('.nav__item[data-page="' + namen[0] + '"]');
    if (!knop) return;
    knop.click();
    var groep = knop.closest('.nav__group');
    if (!groep) return;
    groep.classList.add('is-open');
    var ouder = groep.querySelector('.nav__parent');
    if (ouder) ouder.setAttribute('aria-expanded', 'true');
  })();

  /* ========================================================================
     AUTOMATISCHE MAILS
     Campagnes verstuur je zelf, deze lopen vanzelf. Daarom twee lijsten op
     een pagina met een strook erboven, en niet een rij ertussen: een
     automatische mail heeft geen datum en geen publiek maar een aanleiding.
     ======================================================================== */
  (function () {
    var mailView = document.querySelector('[data-view="email-campaigns"]');
    var rvwView  = document.querySelector('[data-view="auto-review"]');
    if (!mailView || !rvwView) return;

    var segKnoppen = mailView.querySelectorAll("[data-mailtab]");
    var panelen    = mailView.querySelectorAll("[data-mailpane]");
    var mailTab    = "campaigns";

    function zetMailTab(naam) {
      mailTab = naam;
      segKnoppen.forEach(function (k) { k.classList.toggle("is-active", k.dataset.mailtab === naam); });
      panelen.forEach(function (p) { p.hidden = p.dataset.mailpane !== naam; });
      /* "New campaign" hoort bij de campagnelijst. Een automatische mail maak
         je niet aan: de set ligt vast, je zet er een aan. */
      pageAction.hidden = naam !== "campaigns";
    }

    mailView.addEventListener("click", function (e) {
      var knop = e.target.closest("[data-mailtab]");
      if (knop) { zetMailTab(knop.dataset.mailtab); return; }
      if (e.target.closest('[data-autorow="review"]')) openRvw();
    });

    /* Terugkomen uit het instelscherm zet de pagina opnieuw op, inclusief de
       actieknop; de strook moet dan staan waar je hem achterliet. */
    document.addEventListener("pagina", function (e) {
      if (e.detail === "email-campaigns") zetMailTab(mailTab);
    });

    /* ---- Het scherm van de reviewmail ---------------------------------- */
    var rvwAan    = document.getElementById("rvw-on");
    var rvwBody   = document.getElementById("rvw-body");
    var rvwLink   = document.getElementById("rvw-link");
    var rvwWaarsc = document.getElementById("rvw-warn");
    var rvwWacht  = document.getElementById("rvw-delay");
    var rvwBadge  = mailView.querySelector("[data-auto-badge]");
    var rvwMeta   = mailView.querySelector("[data-auto-meta]");
    var VERZONDEN = "212 sent in the last 30 days";

    /* Zonder link wijst de mail nergens heen; dan hoort de schakelaar niet te
       bedienen te zijn in plaats van aan te staan en niets te doen. */
    function zetLinkStand() {
      var leeg = !rvwLink.value.trim();
      rvwWaarsc.hidden = !leeg;
      rvwAan.disabled = leeg;
      if (leeg) rvwAan.checked = false;
    }

    function zetRvwBody() { rvwBody.hidden = !rvwAan.checked; }

    /* De regel in de lijst zegt wat er nu is ingesteld, niet wat er stond. */
    function zetRvwRegel() {
      var wanneer = rvwWacht.options[rvwWacht.selectedIndex].textContent;
      var aan = rvwAan.checked;
      rvwMeta.textContent = aan ? wanneer + " \u00b7 " + VERZONDEN : "Not sending";
      rvwBadge.textContent = aan ? "Active" : "Off";
      rvwBadge.classList.toggle("badge--active", aan);
      rvwBadge.classList.toggle("badge--muted", !aan);
    }

    /* Tijdens het openen verandert er van alles, maar niet door de gebruiker;
       dan valt er ook niets te bewaren. */
    var rvwVullen = false;

    function openRvw() {
      rvwVullen = true;
      zetLinkStand();
      zetRvwBody();
      openPageSub("auto-review", "Ask for a Google review");
      setSavebar(false);
      savebarClaim("autoreview");
      setTimeout(function () { rvwVullen = false; }, 0);
    }

    rvwAan.addEventListener("change", zetRvwBody);
    rvwLink.addEventListener("input", function () { zetLinkStand(); zetRvwBody(); });

    function rvwWijziging(e) {
      if (rvwVullen) return;
      if (e && e.target && e.target.closest && e.target.closest("[data-rvw-test]")) return;
      markUnsaved("Automatic email");
    }
    rvwView.addEventListener("input", rvwWijziging);
    rvwView.addEventListener("change", rvwWijziging);

    rvwView.addEventListener("click", function (e) {
      if (!e.target.closest("[data-rvw-test]")) return;
      showToast("Test email sent to you");
    });

    savebar.addEventListener("click", function (e) {
      if (savebarEigenaar !== "autoreview") return;
      var actie = e.target.closest("[data-save]");
      if (!actie) return;
      if (actie.dataset.save !== "save") { backToList(); return; }
      zetRvwRegel();
      backToList();
      showToast(rvwAan.checked ? "Google review email saved" : "Google review email turned off");
    });
  })();

})();
