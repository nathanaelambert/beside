const $ = (selector) => document.querySelector(selector);
const slides = Array.from(document.querySelectorAll("section"));
const overview = $("dialog");
const pad = (n) => String(n).padStart(2, "0");
let current = -1;

let faceTimer, restoreTimer;
function flipPhotos() {
  clearTimeout(faceTimer);
  clearTimeout(restoreTimer);
  const credits = $(".credits");
  credits.classList.add("swap");
  restoreTimer = setTimeout(() => credits.classList.remove("swap"), 1900);
}

// Only the pictured Check in button opens this note. Visiting the slide
// again starts locked, including after using Back or the overview.
function setNote(open) {
  const button = $("#reveal");
  const images = button.parentElement.querySelectorAll("img");
  images[0].hidden = open;
  images[1].hidden = !open;
  button.setAttribute("aria-expanded", String(open));
  button.setAttribute(
    "aria-label",
    open ? "Close the note" : "Check in and reveal the spoiler",
  );
}
$("#reveal").onclick = (event) => {
  if (slides[current].matches(".secret"))
    setNote(event.currentTarget.getAttribute("aria-expanded") !== "true");
  if (event.detail > 0) event.currentTarget.blur();
};

function enter(slide) {
  $("#show").classList.remove("scenery");
  clearTimeout(faceTimer);
  clearTimeout(restoreTimer);
  $(".credits").classList.remove("swap");
  if (slide.matches(".secret")) setNote(false);
  if (slide.matches(".credits")) faceTimer = setTimeout(flipPhotos, 6200);
  direct(slide);
}

// One persistent camera per island. Coordinates are in the original pixel art,
// so a landmark stays on its mark on a projector and in the rehearsal layout.
const world = $(".world");
const lands = [...world.querySelectorAll(".land")];
const garden = $(".garden");
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
let land, flight, curtain, cut, lastSlide;
let departing;

function frameAt(plane, [x, y, zoom]) {
  const w = world.clientWidth,
    h = world.clientHeight;
  const [width, height] =
    plane.dataset.land === "bay" ? [520, 300] : [450, 255];
  const portrait = w / h < 0.9;
  if (portrait) {
    zoom = 1 + (zoom - 1) * 0.34;
    if (width === 450 || x === 216) x = 310;
  }
  const scale = Math.max(w / width, h / height) * zoom;
  const clamp = (v, min) => Math.min(0, Math.max(v, min));
  const left = clamp(w * 0.5 - x * scale, w - width * scale);
  const top = clamp(
    h * (portrait ? 0.57 : 0.5) - y * scale,
    h - height * scale,
  );
  return `translate3d(${left}px,${top}px,0) scale(${scale})`;
}

function positionCamera(plane, slide, animate, crossing) {
  const target = slide.dataset.camera.split(" ").map(Number);
  const end = frameAt(plane, target);
  const start = getComputedStyle(plane).transform;
  if (flight && flight.effect.target !== plane) {
    const previous = flight.effect.target;
    previous.style.transform = getComputedStyle(previous).transform;
  }
  flight?.cancel();
  plane.style.transform = end;
  if (!animate) return;

  const scenic = slide.matches(".tour");
  const establishing = !lastSlide || crossing;
  if (establishing) {
    // Break through the clouds close to one detail, then reveal the group.
    const arrivals = {
      flat: [326, 129, 2.1],
      us: [300, 135, 1.03],
      zen: [317, 102, 2.25],
      work: [330, 170, 1.96],
      school: [229, 125, 1.06],
      film: [354, 92, 2.2],
      bay: slide.matches(".cover") ? [322, 132, 1.83] : [178, 175, 1.68],
    };
    const first = frameAt(plane, arrivals[plane.dataset.land]);
    const near = frameAt(plane, [
      target[0] + (scenic ? 10 : 7),
      target[1] - 3,
      target[2] * 1.08,
    ]);
    flight = plane.animate(
      [
        { transform: first, easing: "cubic-bezier(.22,.68,.21,1)" },
        { transform: near, offset: 0.22, easing: "ease-out" },
        { transform: end },
      ],
      { duration: 8900, delay: crossing ? 430 : 0, fill: "backwards" },
    );
  } else {
    const previous = lastSlide.dataset.camera.split(" ").map(Number);
    const distance = Math.hypot(
      target[0] - previous[0],
      target[1] - previous[1],
    );
    // On longer flights rise over the paths before descending to the next prop.
    const keys = [{ transform: start }];
    if (distance > 92 && Math.min(target[2], previous[2]) > 1.5) {
      const between = [
        (target[0] + previous[0]) / 2,
        (target[1] + previous[1]) / 2 - 12,
        1.58,
      ];
      // Sample a quadratic curve in screen space so the turn has no hard corner.
      const matrix = (value) => new DOMMatrix(value);
      const a = matrix(start),
        b = matrix(frameAt(plane, between)),
        c = matrix(end);
      for (let i = 1; i < 20; i++) {
        const t = i / 20,
          u = 1 - t;
        const at = (k) => u * u * a[k] + 2 * t * u * b[k] + t * t * c[k];
        keys.push({
          transform: `translate3d(${at("e")}px,${at("f")}px,0) scale(${at("a")})`,
        });
      }
    }
    keys.push({ transform: end });
    flight = plane.animate(keys, {
      duration: 1540,
      delay: 105,
      fill: "backwards",
      easing: "cubic-bezier(.42,0,.19,1)",
    });
  }
}

function direct(slide) {
  const next = lands.find((l) => l.dataset.land === slide.dataset.scene);
  const animate = !reduceMotion.matches;
  const crossing = animate && land && land !== next;
  const growth = slide.matches(".reward");
  // Keep the rewards in view for the rest of the walkthrough, even on a jump.
  const settled = slides.indexOf(slide) > slides.indexOf($(".reward"));
  const delay = !animate
    ? 0
    : growth
      ? 4300
      : crossing
        ? 1460
        : !land
          ? 360
          : 1580;
  slide.style.setProperty("--cue", delay + "ms");
  departing?.classList.remove("leaving");
  if (
    animate &&
    lastSlide &&
    Number(getComputedStyle(lastSlide).opacity) > 0.95
  ) {
    departing = lastSlide;
    departing.classList.add("leaving");
  }
  // A second click during a journey must always land on the newest slide.
  curtain?.cancel();
  cut?.cancel();
  const old = land;
  for (const l of lands) l.hidden = l !== next && !(crossing && l === old);
  if (crossing) {
    // Both shores are covered by the middle of the cloud bank for the cut.
    const clouds = $(".clouds");
    const forward = slides.indexOf(slide) > slides.indexOf(lastSlide);
    curtain = clouds.animate(
      [{ transform: "translateX(-100%)" }, { transform: "translateX(100%)" }],
      {
        duration: 1170,
        direction: forward ? "normal" : "reverse",
        easing: "ease-in-out",
      },
    );
    old.style.zIndex = 1;
    cut = old.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: 585,
      easing: "steps(1,end)",
      fill: "forwards",
    });
    cut.onfinish = () => {
      if (old !== land) old.hidden = true;
      old.style.zIndex = "";
    };
  }
  next.style.zIndex = "";
  positionCamera(next, slide, animate, crossing);
  land = next;
  lastSlide = slide;

  garden.className =
    "garden" + (settled ? " grown" : growth ? " planting" : "");
  world.dataset.mode = slide.matches(".credits,.break,.catalogue")
    ? "center"
    : "side";
  world.classList.toggle("dusk", slide.matches(".secret"));
  const shade = $(".shade");
  shade.getAnimations().forEach((a) => a.cancel());
  if (animate)
    shade.animate(
      [
        { opacity: 1 },
        { opacity: 0, offset: 0.18 },
        { opacity: 0, offset: 0.86 },
        { opacity: 1 },
      ],
      {
        duration: delay + 330,
        easing: "linear",
      },
    );
}
let width = world.clientWidth,
  height = world.clientHeight;
new ResizeObserver(() => {
  if (land && (world.clientWidth !== width || world.clientHeight !== height)) {
    width = world.clientWidth;
    height = world.clientHeight;
    positionCamera(land, lastSlide, false, false);
  }
}).observe(world);

slides.forEach((slide, i) => {
  slide.addEventListener("animationend", (e) => {
    if (e.animationName === "depart") slide.classList.remove("leaving");
  });
  $("#steps").append(document.createElement("i"));
  const button = document.createElement("button");
  button.textContent = pad(i + 1) + "  ·  " + slide.dataset.label;
  button.addEventListener("click", () => {
    overview.close();
    show(i);
  });
  $("#list").append(button);
});

function show(index) {
  index = Math.max(0, Math.min(slides.length - 1, index));
  if (index === current) return;
  current = index;
  const slide = slides[index];
  enter(slide);
  slides.forEach((s, i) => {
    s.classList.toggle("active", i === index);
    $("#steps").children[i].classList.toggle("done", i <= index);
    $("#list").children[i].setAttribute("aria-current", String(i === index));
  });
  $("#counter").textContent = pad(index + 1) + " / " + pad(slides.length);
  $("#prev").disabled = index === 0;
  $("#next").disabled = index === slides.length - 1;
  document.dispatchEvent(new Event("slidechange"));
  history.replaceState(null, "", "#" + (index + 1));
}
const fromHash = () => show((parseInt(location.hash.slice(1), 10) || 1) - 1);
window.addEventListener("hashchange", fromHash);
fromHash();

function openOverview() {
  overview.showModal();
  $("#list").children[current].focus();
}
async function fullScreen() {
  if (document.fullscreenElement) await document.exitFullscreen();
  else await document.documentElement.requestFullscreen();
}
if (!document.fullscreenEnabled) $("#full").hidden = true;
$("#full").onclick = fullScreen;
$("#index").onclick = openOverview;
$("#dismiss").onclick = () => overview.close();
$("#prev").onclick = () => show(current - 1);
$("#next").onclick = () => show(current + 1);

window.addEventListener("keydown", (event) => {
  if (overview.open || event.metaKey || event.ctrlKey || event.altKey) return;
  const key = event.key.toLowerCase();
  if (key === " " && event.target.closest("aside, #reveal")) return;
  const actions = {
    arrowright: () => show(current + 1),
    arrowdown: () => show(current + 1),
    pagedown: () => show(current + 1),
    " ": () => show(current + (event.shiftKey ? -1 : 1)),
    arrowleft: () => show(current - 1),
    arrowup: () => show(current - 1),
    pageup: () => show(current - 1),
    home: () => show(0),
    end: () => show(slides.length - 1),
    i: () => $("#show").classList.toggle("scenery"),
    g: openOverview,
    p: () => {
      if (slides[current].matches(".credits"))
        $(".credits").classList.toggle("photos");
    },
    b: () => {
      if (slides[current].matches(".credits")) flipPhotos();
    },
    f: () => {
      if (document.fullscreenEnabled) fullScreen();
    },
    escape: () => {
      $("#show").classList.remove("scenery");
    },
  };
  if (Object.hasOwn(actions, key)) {
    event.preventDefault();
    if (!event.repeat) actions[key]();
  }
});

let start;
$("#show").addEventListener(
  "touchstart",
  (e) => {
    start = e.touches.length === 1 ? e.touches[0] : null;
  },
  { passive: true },
);
$("#show").addEventListener("touchend", (e) => {
  if (!start) return;
  const dx = e.changedTouches[0].clientX - start.clientX;
  const dy = e.changedTouches[0].clientY - start.clientY;
  if (Math.abs(dx) > 42 && Math.abs(dx) > 1.5 * Math.abs(dy))
    show(current + Math.sign(-dx));
  start = null;
});
