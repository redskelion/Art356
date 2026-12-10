let art = {};
let player, enemies, bullets, enemyBullets;
let wave, kills, state;
let dt, now;
const W = 900, H = 600;
const enemyTypes = {
  grunt: { hp: 100, speed: 90, damage: 10, size: 96, r: 20 },
  golem: { hp: 300, speed: 30, damage: 25, size: 150, r: 38 },
  driller: { hp: 125, speed: 65, damage: 15, size: 105, r: 24 },
  slasher: { hp: 150, speed: 110, damage: 20, size: 135, r: 23 }
};

function setup() {
  const files = {skel:'skel.png', grunt:'ZeroGrunt.png', golem:'ZeroGolem.png',
    driller:'driller.png', slasher:'slasher.png', projectiles:'projectiles.png'};
  for (let id in files) loadImage(files[id], img => art[id] = img,
    () => console.warn('Missing sprite: ' + files[id]));
  createCanvas(W, H);
  fitCanvas();
  document.body.style.margin = "0";
  document.body.style.overflow = "hidden";
  document.body.style.background = "#1b1a27";
  imageMode(CENTER);
  textFont('monospace');
  noSmooth();
  state = 'menu';
}

function fitCanvas() {
  let zoom = min(windowWidth/W, windowHeight/H);
  let canvas = document.querySelector("canvas");
  canvas.style.width = W*zoom + "px";
  canvas.style.height = H*zoom + "px";
  canvas.style.display = "block";
  canvas.style.margin = "auto";
  canvas.style.position = "absolute";
  canvas.style.inset = "0";
}

function windowResized() { fitCanvas(); }

function startGame() {
  player = { x: W/2, y: H/2, hp: 100, maxHP: 100, attack: 10, melee: 50, cooldown: 1, face: 1, moving: false,
    fire: -1000, sword: -1000, shield: -12000, hurt: -1000, angle: 0 };
  enemies = [];
  bullets = [];
  enemyBullets = [];
  wave = 0;
  kills = 0;
  state = 'play';
  spawnWave();
}

function draw() {
  now = millis();
  dt = min(deltaTime / 1000, 0.05);
  drawArena();
  if (state === 'menu' || state === 'help') { drawMenu(); return; }
  if (state === 'play') {
    updatePlayer();
    updateEnemies();
    updateBullets();
    if (player.hp <= 0) state = 'dead';
    if (state === 'play' && enemies.length === 0) {
      bullets = [];
      enemyBullets = [];
      state = 'upgrade';
    }
  }
  for (let e of enemies) drawEnemy(e);
  for (let b of bullets) drawBullet(b, 1);
  for (let b of enemyBullets) drawBullet(b, 0);
  drawPlayer();
  drawHUD();
  if (state === 'upgrade') drawUpgrades();
  if (state === 'dead') {
    screenMessage('GAME OVER', 'Wave ' + wave + ' | Kills ' + kills, 'RESTART');
    menuButton('MAIN MENU',W/2-90,H/2+112,180,48);
  }
}

// Player movement and abilities
function updatePlayer() {
  let dx = Number(keyIsDown(68)) - Number(keyIsDown(65));
  let dy = Number(keyIsDown(83)) - Number(keyIsDown(87));
  player.moving = dx !== 0 || dy !== 0;
  if (player.moving) {
    let length = sqrt(dx*dx + dy*dy);
    player.x += dx / length * 200 * dt;
    player.y += dy / length * 200 * dt;
  }
  player.x = constrain(player.x, 22, W-22);
  player.y = constrain(player.y, 22, H-22);
  player.face = mouseX < player.x ? -1 : 1;
  if (mouseIsPressed && now-player.fire >= 250*player.cooldown) {
    player.fire = now;
    let a = atan2(mouseY-player.y, mouseX-player.x);
    bullets.push({ x: player.x, y: player.y, a, speed: 360, damage: player.attack, r: 7 });
  }
  if (keyIsDown(69) && now-player.sword >= 350*player.cooldown) {
    player.sword = now;
    player.angle = atan2(mouseY-player.y, mouseX-player.x);
    for (let e of enemies) {
      let a = atan2(e.y-player.y, e.x-player.x);
      let difference = atan2(sin(a-player.angle), cos(a-player.angle));
      if (dist(e.x,e.y,player.x,player.y) <= 95 && abs(difference) < PI/2) e.hp -= player.melee;
    }
    enemyBullets = enemyBullets.filter(b => dist(b.x,b.y,player.x,player.y) > 95);
  }
  if (keyIsDown(81) && now-player.shield >= 12000*player.cooldown) player.shield = now;
}

function shieldActive() {
  return now-player.shield < 3000;
}

function hurtPlayer(damage) {
  if (shieldActive() || now-player.hurt < 600) return;
  player.hp = max(0, player.hp-damage);
  player.hurt = now;
}

// Each wave introduces more enemies.
function spawnWave() {
  wave++;
  let count = min(4 + wave*2, 40);
  for (let i=0; i<count; i++) {
    let type = 'grunt';
    if (wave >= 4 && (i === 0 || random() < 0.2)) type = 'slasher';
    else if (wave >= 3 && random() < 0.3) type = 'driller';
    else if (wave >= 2 && random() < 0.25) type = 'golem';
    let side = floor(random(4));
    let x = side === 0 ? 25 : side === 1 ? W-25 : random(25,W-25);
    let y = side === 2 ? 25 : side === 3 ? H-25 : random(25,H-25);
    let stats = enemyTypes[type];
    enemies.push({ ...stats, type, x, y, maxHP: stats.hp,
      face: 1, attack: -10000, moving: true });
  }
}

function updateEnemies() {
  for (let e of enemies) {
    if (e.hp <= 0) continue;
    let d = dist(e.x,e.y,player.x,player.y);
    let a = atan2(player.y-e.y,player.x-e.x);
    e.face = player.x < e.x ? -1 : 1;
    // Slasher warns, then rushes toward the player's previous position.
    if (e.type === 'slasher') {
      if (d < 260 && now-e.attack > 2200) {
        e.attack = now; e.rushAngle = a; e.rushHit = false;
      }
      let elapsed = now-e.attack;
      if (elapsed < 680) {
        e.moving = false;
        if (elapsed >= 500) {
          e.x = constrain(e.x+cos(e.rushAngle)*650*dt,15,W-15);
          e.y = constrain(e.y+sin(e.rushAngle)*650*dt,15,H-15);
          if (!e.rushHit && dist(e.x,e.y,player.x,player.y)<45) {
            hurtPlayer(e.damage); e.rushHit = true;
          }
        }
        continue;
      }
      if (elapsed < 1100) continue;
    }
    let range = e.type === 'driller' ? 230 : e.r+22;
    e.moving = d > range;
    if (e.moving) {
      e.x += cos(a)*e.speed*dt;
      e.y += sin(a)*e.speed*dt;
    } else if (e.type !== 'slasher' && now-e.attack > (e.type === 'golem' ? 1800 : 1100)) {
      e.attack = now;
      if (e.type === 'driller') {
        enemyBullets.push({ x:e.x, y:e.y, a, speed:220, damage:e.damage, r:8 });
      } else hurtPlayer(e.damage);
    }
    // Keep enemies from stacking on top of each other.
    for (let other of enemies) {
      if (other === e || other.hp <= 0) continue;
      let gap = dist(e.x,e.y,other.x,other.y);
      if (gap > 0 && gap < e.r+other.r) {
        e.x += (e.x-other.x)/gap*35*dt;
        e.y += (e.y-other.y)/gap*35*dt;
      }
    }
    e.x = constrain(e.x, 15, W-15);
    e.y = constrain(e.y, 15, H-15);
  }
  removeDead();
}

function removeDead() {
  for (let i=enemies.length-1; i>=0; i--) {
    if (enemies[i].hp <= 0) {
      enemies.splice(i,1);
      kills++;
    }
  }
}

// Projectiles and collision detection
function updateBullets() {
  for (let i=bullets.length-1; i>=0; i--) {
    let b = bullets[i];
    moveBullet(b);
    let hit = enemies.find(e => e.hp > 0 && dist(b.x,b.y,e.x,e.y) < b.r+e.r);
    if (hit) hit.hp -= b.damage;
    if (hit || outside(b)) bullets.splice(i,1);
  }
  for (let i=enemyBullets.length-1; i>=0; i--) {
    let b = enemyBullets[i];
    moveBullet(b);
    let hit = dist(b.x,b.y,player.x,player.y) < b.r+18;
    if (hit) hurtPlayer(b.damage);
    if (hit || outside(b)) enemyBullets.splice(i,1);
  }
  removeDead();
}

function moveBullet(b) {
  b.x += cos(b.a)*b.speed*dt;
  b.y += sin(b.a)*b.speed*dt;
}

function outside(b) {
  return b.x < -30 || b.x > W+30 || b.y < -30 || b.y > H+30;
}

// Sprite sheets: four columns, four rows (projectiles have two rows).
function sprite(id,row,col,x,y,size,face=1,angle=0) {
  let img = art[id];
  if (!img) {
    push(); noStroke(); fill(id === 'skel' ? '#e44' : id === 'projectiles' ? '#fa4' : '#a65bd4');
    circle(x,y,id === 'projectiles' ? 14 : size*0.45); pop(); return;
  }
  let rows = id === 'projectiles' ? 2 : id === 'slasher' && img.height > img.width * 1.3 ? 6 : 4;
  let sw = img.width/4, sh = img.height/rows;
  push();
  translate(x,y);
  rotate(angle);
  scale(face,1);
  image(img,0,0,size,size,round(col*sw),round(row*sh),round((col+1)*sw)-round(col*sw),round((row+1)*sh)-round(row*sh));
  pop();
}

function drawPlayer() {
  let row = player.moving ? 1 : 0;
  let col = floor(now/120)%4;
  if (now-player.sword < 240) {
    row = 3;
    col = min(3,floor((now-player.sword)/60));
  } else if (now-player.fire < 200) {
    row = 2;
    col = min(3,floor((now-player.fire)/50));
  }
  push();
  if (now-player.hurt < 150) tint(255,100,100);
  sprite('skel',row,col,player.x,player.y,96,player.face);
  pop();
  if (shieldActive()) {
    noFill();
    stroke(255,110,20);
    strokeWeight(5);
    circle(player.x,player.y,90);
  }
}

function drawEnemy(e) {
  let row = e.moving ? 1 : 0;
  let col = floor(now/140)%4;
  if (now-e.attack < 400) {
    row = 2;
    col = min(3,floor((now-e.attack)/100));
  }
  if (e.type === 'slasher' && now-e.attack < 680) {
    row = 2; col = min(3,floor((now-e.attack)/170));
    if (now-e.attack < 500) {
      stroke(230,90,90); strokeWeight(2);
      line(e.x,e.y,e.x+cos(e.rushAngle)*117,e.y+sin(e.rushAngle)*117);
    }
  }
  sprite(e.type,row,col,e.x,e.y,e.size,e.face);
  noStroke();
  fill(40);
  rect(e.x-23,e.y-e.size/2,46,5);
  fill(170,65,230);
  rect(e.x-23,e.y-e.size/2,46*e.hp/e.maxHP,5);
}

function drawBullet(b,row) {
  sprite('projectiles',row,floor(now/80)%4,b.x,b.y,40,1,b.a);
}

function drawArena() {
  background(27,26,39);
  stroke(42,41,55);
  strokeWeight(1);
  for (let x=0; x<W; x+=50) line(x,0,x,H);
  for (let y=0; y<H; y+=50) line(0,y,W,y);
}

function drawHUD() {
  noStroke();
  fill(15,15,25,220);
  rect(0,0,W,65);
  fill(60);
  rect(20,16,180,15);
  fill(225,55,65);
  rect(20,16,180*player.hp/player.maxHP,15);
  fill(255);
  textAlign(LEFT,TOP);
  textSize(14);
  text('HP: '+player.hp+'/'+player.maxHP,20,35);
  text('WAVE '+wave+'   KILLS '+kills,235,18);
  text('Q Shield: '+max(0,ceil((12000*player.cooldown-now+player.shield)/1000))+'s',610,18);
  text('WASD Move | Click Fire | E Sword | Q Shield',235,39);

}

function screenMessage(title,subtitle,button) {
  noStroke();
  fill(10,8,20,220);
  rect(0,0,W,H);
  fill(215,175,255);
  textAlign(CENTER,CENTER);
  textSize(34);
  text(title,W/2,H/2-40);
  fill(255);
  textSize(16);
  text(subtitle,W/2,H/2+15);
  fill(75,45,105);
  rect(W/2-90,H/2+50,180,48,6);
  fill(255);
  text(button,W/2,H/2+74);
}

const upgrades = ['Attack +5', 'Max HP +20', 'Heal 50 HP', 'Cooldown -10%', 'Melee +10'];

function menuButton(label, x, y, w, h) {
  noStroke();
  fill(insideButton(x,y,w,h) ? '#9653a8' : '#4b2d69');
  rect(x,y,w,h,6);
  fill(255); textSize(18); textAlign(CENTER,CENTER);
  text(label,x+w/2,y+h/2);
}

function insideButton(x,y,w,h) {
  return mouseX >= x && mouseX <= x+w && mouseY >= y && mouseY <= y+h;
}

function drawMenu() {
  fill(240,80,80); noStroke(); textAlign(CENTER,CENTER); textSize(42);
  text('ENDLESS ECLIPSE: ROGUE',W/2,125);
  fill(255); textSize(16); text('Diego Gomez December 2026',W/2,175);
  if (state === 'menu') {
    menuButton('START',300,260,300,55);
    menuButton('HOW TO PLAY',300,335,300,55);
  } else {
    textSize(19);
    text('WASD - Move\nMouse - Aim and fire\nE - Sword attack\nQ - Fire shield\nDefeat all enemies to complete a wave.\nChoose one upgrade after each wave.',W/2,315);
    menuButton('BACK',300,460,300,55);
  }
}

function drawUpgrades() {
  noStroke(); fill(10,8,20,235); rect(0,0,W,H);
  fill(255,205,100); textAlign(CENTER,CENTER); textSize(32);
  text('WAVE '+wave+' COMPLETE!',W/2,95);
  fill(255); textSize(16); text('Choose one upgrade',W/2,145);
  for (let i=0; i<upgrades.length; i++) menuButton(upgrades[i],275,190+i*65,350,50);
}

function chooseUpgrade(i) {
  if (i === 0) player.attack += 5;
  if (i === 1) { player.maxHP += 20; player.hp += 20; }
  if (i === 2) player.hp = min(player.maxHP,player.hp+50);
  if (i === 3) player.cooldown = max(0.4,player.cooldown*0.9);
  if (i === 4) player.melee += 10;
  spawnWave();
  state = 'play';
}

function mousePressed() {
  if (state === 'menu') {
    if (insideButton(300,260,300,55)) {
      if (!fullscreen()) fullscreen(true);
      startGame();
    }
    else if (insideButton(300,335,300,55)) state = 'help';
  } else if (state === 'help') {
    if (insideButton(300,460,300,55)) state = 'menu';
  } else if (state === 'upgrade') {
    for (let i=0; i<upgrades.length; i++) {
      if (insideButton(275,190+i*65,350,50)) { chooseUpgrade(i); break; }
    }
  } else if (state === 'dead') {
    if (insideButton(W/2-90,H/2+50,180,48)) startGame();
    else if (insideButton(W/2-90,H/2+112,180,48)) state = 'menu';
  }
}

function keyPressed() {
  if (state === 'dead' && (key === 'r' || key === 'R')) startGame();
  if (keyCode === 27 && (state === 'dead' || state === 'help')) state = 'menu';
}
