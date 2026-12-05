// Reserve room for the on-screen gamepad (visible on touch devices only) so
// the board ends above it instead of underneath it. When the gamepad is
// hidden (desktop), offsetHeight is 0 and no space is reserved.
const gamepad = document.getElementById("snake-gamepad");
const gamepadOffset =
  gamepad && gamepad.offsetHeight
    ? Math.round(window.innerHeight - gamepad.getBoundingClientRect().top)
    : 0;

// [hareket-kaydi] Oyun alanı, alttaki SQL hareket panelinin üstünde bitsin
const hkPanel = document.getElementById("hk-panel");
const hkPanelOffset = hkPanel ? hkPanel.offsetHeight : 0;

const mySnakeBoard = new SNAKE.Board({
  boardContainer: "game-area",
  fullScreen: true,
  bottomOffset: Math.max(gamepadOffset, hkPanelOffset),
  premoveOnPause: false,
  dialogControls: document.getElementById("snake-dialog-controls"),
  onLengthUpdate: (length) => {
    console.log(`Length: ${length}`);
    window.HareketKaydi && window.HareketKaydi.uzunlukGuncelle(length); // [hareket-kaydi]
  },
  onPauseToggle: (isPaused) => {
    console.log(`Is paused: ${isPaused}`);
  },
  onInit: (params) => {
    console.log("init!");
    console.log(params);
  },
  onWin: () => {
    console.log("wn!");
    window.HareketKaydi && window.HareketKaydi.bitir("Kazandı"); // [hareket-kaydi]
  },
  onDeath: () => {
    console.log("dead!");
    window.HareketKaydi && window.HareketKaydi.bitir("Çarptı"); // [hareket-kaydi]
  },
});

// Wire up the on-screen gamepad shown on touch devices (markup in index.html).
document.querySelectorAll("#snake-gamepad button").forEach((btn) => {
  btn.addEventListener("pointerdown", (evt) => {
    evt.preventDefault();
    window.HAREKET_KAYNAK = "Ekran butonu"; // [hareket-kaydi]
    mySnakeBoard.simulateKeyPress(parseInt(btn.dataset.key, 10));
    window.HAREKET_KAYNAK = "Klavye";
  });
});
