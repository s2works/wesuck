/* ============================================================
   We Suck — interactions
   ============================================================ */
(function () {
  "use strict";

  /* ---------- Year ---------- */
  var yearEl = document.getElementById("year");
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  /* ---------- Nav scrolled state ---------- */
  var nav = document.getElementById("nav");
  function onScroll() {
    var y = window.scrollY || window.pageYOffset;
    if (nav) nav.classList.toggle("scrolled", y > 40);
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  /* ---------- Mobile menu ---------- */
  var toggle = document.getElementById("navToggle");
  var links = document.getElementById("navLinks");

  function closeMenu() {
    if (!links) return;
    links.classList.remove("open");
    document.body.classList.remove("menu-open");
    toggle.setAttribute("aria-expanded", "false");
  }
  if (toggle && links) {
    toggle.addEventListener("click", function () {
      var open = links.classList.toggle("open");
      document.body.classList.toggle("menu-open", open);
      toggle.setAttribute("aria-expanded", String(open));
    });
    links.querySelectorAll("a").forEach(function (a) {
      a.addEventListener("click", closeMenu);
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") closeMenu();
    });
    // Tap outside the panel (on the scrim) to close
    document.addEventListener("click", function (e) {
      if (!document.body.classList.contains("menu-open")) return;
      if (nav.contains(e.target)) return;
      closeMenu();
    });
  }

  /* ---------- Reveal on scroll ---------- */
  var revealEls = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add("in");
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -6% 0px" });
    revealEls.forEach(function (el) { io.observe(el); });
  } else {
    revealEls.forEach(function (el) { el.classList.add("in"); });
  }

  /* ---------- Animated stat counters ---------- */
  var counters = document.querySelectorAll(".stat__num[data-count]");
  if ("IntersectionObserver" in window && counters.length) {
    var cObs = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var el = entry.target;
        var target = parseInt(el.getAttribute("data-count"), 10);
        var start = null;
        var dur = 1400;
        function step(ts) {
          if (start === null) start = ts;
          var p = Math.min((ts - start) / dur, 1);
          var eased = 1 - Math.pow(1 - p, 3);
          el.textContent = Math.round(eased * target);
          if (p < 1) requestAnimationFrame(step);
        }
        requestAnimationFrame(step);
        cObs.unobserve(el);
      });
    }, { threshold: 0.6 });
    counters.forEach(function (el) { cObs.observe(el); });
  }

  /* ---------- Hero parallax ---------- */
  var heroBg = document.querySelector(".hero__bg");
  if (heroBg && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    window.addEventListener("scroll", function () {
      var y = window.scrollY || window.pageYOffset;
      if (y < window.innerHeight) {
        heroBg.style.transform = "scale(1.08) translateY(" + y * 0.18 + "px)";
      }
    }, { passive: true });
  }

  /* ---------- Quote forms (hero quick quote + main form) ---------- */
  // "How many seats?" only makes sense for seating — hide it (and disable it,
  // so it's left out of the submission) for other items.
  var SEAT_INTERESTS = ["Couch", "Sectional"];

  function updateSeats(form) {
    var interest = form.querySelector(".js-interest");
    var field = form.querySelector(".js-seats-field");
    var select = form.querySelector(".js-seats");
    if (!interest || !field || !select) return;
    var show = SEAT_INTERESTS.indexOf(interest.value) !== -1;
    field.hidden = !show;
    select.disabled = !show;
  }

  /* ---------- Photo uploads ----------
     Photos are shrunk in the browser (max 1600px, JPEG) so a 5 MB phone picture
     goes out as ~300 KB — the whole request has to stay under Vercel's 4.5 MB limit. */
  var MAX_PHOTOS = 5;
  var MAX_EDGE = 1600;

  function shrinkPhoto(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        var scale = Math.min(1, MAX_EDGE / Math.max(img.naturalWidth, img.naturalHeight));
        var w = Math.round(img.naturalWidth * scale);
        var h = Math.round(img.naturalHeight * scale);
        var canvas = document.createElement("canvas");
        canvas.width = w; canvas.height = h;
        var ctx = canvas.getContext("2d");
        ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, w, h); // flatten transparent PNGs
        ctx.drawImage(img, 0, 0, w, h);
        URL.revokeObjectURL(url);
        var dataUrl = canvas.toDataURL("image/jpeg", 0.8);
        var base = (file.name || "photo").replace(/\.[^.]+$/, "").replace(/[^\w-]+/g, "-").slice(0, 40) || "photo";
        resolve({ name: base + ".jpg", type: "image/jpeg", data: dataUrl.split(",")[1], preview: dataUrl });
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error("unreadable")); };
      img.src = url;
    });
  }

  function setupPhotos(form) {
    var input = form.querySelector(".js-photos");
    if (!input) return null;
    var list = form.querySelector(".js-photo-list");
    var note = form.querySelector(".js-photo-note");
    var photos = [];

    function showNote(msg) { note.textContent = msg || ""; note.hidden = !msg; }

    function render() {
      list.innerHTML = "";
      photos.forEach(function (p, idx) {
        var li = document.createElement("li");
        var img = document.createElement("img");
        img.src = p.preview; img.alt = "Photo " + (idx + 1);
        var btn = document.createElement("button");
        btn.type = "button"; btn.className = "upload__remove";
        btn.setAttribute("aria-label", "Remove photo " + (idx + 1));
        btn.textContent = "×";
        btn.addEventListener("click", function () { photos.splice(idx, 1); showNote(""); render(); });
        li.appendChild(img); li.appendChild(btn); list.appendChild(li);
      });
    }

    input.addEventListener("change", function () {
      var files = Array.prototype.slice.call(input.files || []).filter(function (f) {
        return /^image\//.test(f.type) || /\.(jpe?g|png|webp|heic|heif)$/i.test(f.name);
      });
      input.value = ""; // allow picking the same file again later
      var room = Math.max(MAX_PHOTOS - photos.length, 0);
      var limitMsg = files.length > room
        ? "Up to " + MAX_PHOTOS + " photos — " + (room ? "we kept the first " + room + "." : "remove one to add another.")
        : "";
      files = files.slice(0, room);
      if (!files.length) { showNote(limitMsg); return; }
      showNote("Adding photos…");
      Promise.all(files.map(function (f) { return shrinkPhoto(f).catch(function () { return null; }); }))
        .then(function (results) {
          var bad = results.filter(function (r) { return !r; }).length;
          results.forEach(function (r) { if (r) photos.push(r); });
          render();
          showNote(bad ? bad + " photo(s) couldn't be read — try a JPG or PNG, or text them to us." : limitMsg);
        });
    });

    return {
      get: function () { return photos.map(function (p) { return { name: p.name, type: p.type, data: p.data }; }); },
      clear: function () { photos = []; render(); showNote(""); }
    };
  }

  document.querySelectorAll(".js-quote-form").forEach(function (form) {
    var statusEl = form.querySelector(".form-status");
    var submitBtn = form.querySelector('button[type="submit"]');
    var interest = form.querySelector(".js-interest");
    var photoField = setupPhotos(form);

    if (interest) {
      interest.addEventListener("change", function () { updateSeats(form); });
      updateSeats(form);
    }

    function setStatus(msg, type) {
      if (!statusEl) return;
      statusEl.textContent = msg;
      statusEl.className = "form-status" + (type ? " form-status--" + type : "");
    }

    form.addEventListener("submit", function (e) {
      e.preventDefault();

      var payload = {};
      new FormData(form).forEach(function (value, key) {
        if (typeof value === "string") payload[key] = value;
      });
      payload.photos = photoField ? photoField.get() : [];

      var btnText = submitBtn ? submitBtn.textContent : "";
      if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = "Sending…"; }
      setStatus("", "");

      fetch(form.getAttribute("action"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      }).then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        form.reset();
        updateSeats(form);
        if (photoField) photoField.clear();
        setStatus("Thanks — your request is on its way. We'll be in touch shortly.", "success");
      }).catch(function () {
        setStatus("Sorry, that didn't go through. Please call or text us at (506) 588-5225.", "error");
      }).finally(function () {
        if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = btnText; }
      });
    });
  });

  // Service cards pre-select what needs cleaning in the main form.
  var mainForm = document.getElementById("contactForm");
  var mainInterest = mainForm && mainForm.querySelector(".js-interest");
  if (mainInterest) {
    document.querySelectorAll("[data-interest]").forEach(function (el) {
      el.addEventListener("click", function () {
        mainInterest.value = el.getAttribute("data-interest");
        updateSeats(mainForm);
      });
    });
  }

  // Hero starter form: copy what they typed into the full form, then take them there.
  var starter = document.querySelector(".js-quote-start");
  if (starter && mainForm) {
    starter.addEventListener("submit", function (e) {
      e.preventDefault();
      ["name", "phone", "interest"].forEach(function (key) {
        var from = starter.elements[key], to = mainForm.elements[key];
        if (from && to && from.value.trim()) to.value = from.value;
      });
      updateSeats(mainForm);
      var next = ["name", "phone"].map(function (k) { return mainForm.elements[k]; })
        .filter(function (el) { return el && !el.value.trim(); })[0] || mainForm.elements.email;
      document.getElementById("contact").scrollIntoView({ behavior: "smooth", block: "start" });
      setTimeout(function () { if (next) next.focus({ preventScroll: true }); }, 700);
    });
  }

  /* ---------- Mobile sticky CTA: hidden over the hero and the quote form ---------- */
  var msgr = document.getElementById("msgr");
  var sticky = document.getElementById("stickyCta");
  var hero = document.getElementById("home");
  var contact = document.getElementById("contact");
  if (sticky && hero && contact && "IntersectionObserver" in window) {
    var heroVisible = true, contactVisible = false;
    var sObs = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.target === hero) heroVisible = entry.isIntersecting;
        if (entry.target === contact) contactVisible = entry.isIntersecting;
      });
      sticky.classList.toggle("show", !heroVisible && !contactVisible);
      if (msgr) msgr.classList.toggle("lifted", !heroVisible && !contactVisible);
    }, { threshold: 0.05 });
    sObs.observe(hero);
    sObs.observe(contact);
  }

  /* ---------- Results carousel: arrows advance one card, wrapping at either end ---------- */
  function makeCarousel(grid, prevBtn, nextBtn) {
    if (!grid || !prevBtn || !nextBtn) return;
    var navEl = prevBtn.parentElement;
    function maxScroll() { return grid.scrollWidth - grid.clientWidth; }

    function updateNav() { navEl.hidden = maxScroll() <= 4; }

    function cardStep() {
      var first = grid.firstElementChild;
      if (!first) return grid.clientWidth;
      var gap = parseFloat(getComputedStyle(grid).columnGap) || 0;
      return first.getBoundingClientRect().width + gap;
    }

    [[prevBtn, -1], [nextBtn, 1]].forEach(function (cfg) {
      var btn = cfg[0], dir = cfg[1];
      btn.addEventListener("click", function () {
        var max = maxScroll();
        if (dir < 0 && grid.scrollLeft <= 2) {
          grid.scrollTo({ left: max, behavior: "smooth" });
        } else if (dir > 0 && grid.scrollLeft >= max - 2) {
          grid.scrollTo({ left: 0, behavior: "smooth" });
        } else {
          grid.scrollBy({ left: dir * cardStep(), behavior: "smooth" });
        }
      });
    });
    window.addEventListener("resize", updateNav);
    updateNav();
  }

  makeCarousel(
    document.getElementById("resultsGrid"),
    document.getElementById("resultsPrev"),
    document.getElementById("resultsNext")
  );

  /* ---------- Before / after slider ---------- */
  document.querySelectorAll(".ba").forEach(function (ba) {
    var range = ba.querySelector(".ba__range");
    if (!range) return;
    function set() { ba.style.setProperty("--pos", range.value + "%"); }
    range.addEventListener("input", set);
    set();
  });

  /* ---------- Reviews marquee (continuous auto-scroll) ---------- */
  var reviewsTrack = document.getElementById("reviewsTrack");
  if (reviewsTrack) {
    // Duplicate the original card set once so translating the track exactly
    // -50% loops seamlessly, forever, in one direction.
    var originalReviews = Array.prototype.slice.call(reviewsTrack.children);
    originalReviews.forEach(function (card) {
      var clone = card.cloneNode(true);
      clone.setAttribute("aria-hidden", "true");
      reviewsTrack.appendChild(clone);
    });

    // Keep a constant visual speed regardless of how many cards exist.
    var REVIEWS_SPEED_PX_PER_SEC = 40;
    function sizeReviewsMarquee() {
      var setWidth = reviewsTrack.scrollWidth / 2;
      reviewsTrack.style.setProperty("--reviews-duration", setWidth / REVIEWS_SPEED_PX_PER_SEC + "s");
    }
    sizeReviewsMarquee();
    window.addEventListener("resize", sizeReviewsMarquee);
  }


  /* ---------- Messenger pop-up: shows once after a few seconds; closing it keeps it closed ---------- */
  (function () {
    var bubble = document.getElementById("msgrBubble");
    var close = document.getElementById("msgrClose");
    if (!bubble || !close) return;
    var KEY = "wesuck-msgr-closed";
    var closed = false;
    try { closed = localStorage.getItem(KEY) === "1"; } catch (e) {}
    function hide() {
      bubble.hidden = true;
      try { localStorage.setItem(KEY, "1"); } catch (e) {}
    }
    close.addEventListener("click", hide);
    bubble.querySelector(".msgr__start").addEventListener("click", hide);
    if (!closed) setTimeout(function () { bubble.hidden = false; }, 6000);
  })();
})();
