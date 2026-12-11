// Moteur 3D Three.js : Avenue du RAG ("Chari3"), 6 bâtiments/portes, intérieurs QCM/TP et avatars étudiants

window.World3D = (function () {
  let scene, camera, renderer, animId;
  let streetGroup, interiorGroup;
  let playerGroup, playerLimbs = {};
  let mode = "street"; // "street" | "interior"
  let currentChapterId = 1;

  let chaptersRef = [];
  let progressRef = {};
  let currentStudent = null;

  const keys = {};
  const touchInput = { x: 0, z: 0 };
  let doorObjects = []; // { id, mesh, barrier, ring, pos, type: "chapter"|"qcm"|"tp"|"exit", label }
  let nearestInteractable = null;
  let onPromptChange = null;
  let onInteract = null;
  let clock = null;

  // Coordonnées de la rue (6 bâtiments alternés gauche / droite)
  const CHAPTER_SPOTS = [
    { id: 1, x: -9.5, z: -8,   side: "left" },
    { id: 2, x:  9.5, z: -26,  side: "right" },
    { id: 3, x: -9.5, z: -44,  side: "left" },
    { id: 4, x:  9.5, z: -62,  side: "right" },
    { id: 5, x: -9.5, z: -80,  side: "left" },
    { id: 6, x:  9.5, z: -98,  side: "right" }
  ];

  function makeTextSprite(title, subtitle, bgColor, borderColor, w = 512, h = 160) {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = bgColor || "rgba(15, 23, 42, 0.92)";
    roundRect(ctx, 8, 8, w - 16, h - 16, 22);
    ctx.fill();

    ctx.lineWidth = 5;
    ctx.strokeStyle = borderColor || "#38bdf8";
    roundRect(ctx, 8, 8, w - 16, h - 16, 22);
    ctx.stroke();

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 32px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(title, w / 2, subtitle ? h * 0.37 : h * 0.5);

    if (subtitle) {
      ctx.fillStyle = "#cbd5e1";
      ctx.font = "22px Segoe UI, sans-serif";
      ctx.fillText(subtitle, w / 2, h * 0.70);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(w / 85, h / 85, 1);
    return sprite;
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function buildAvatar(student) {
    const av = student.avatar;
    const group = new THREE.Group();
    const limbs = {};

    const jacketMat = new THREE.MeshStandardMaterial({ color: av.jacket, roughness: 0.45 });
    const accentMat = new THREE.MeshStandardMaterial({ color: av.accent, emissive: av.accent, emissiveIntensity: 0.25, roughness: 0.3 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: av.pants, roughness: 0.65 });
    const skinMat = new THREE.MeshStandardMaterial({ color: av.skin, roughness: 0.55 });
    const hairMat = new THREE.MeshStandardMaterial({ color: av.hair, roughness: 0.6 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 });

    // Jambes
    const legGeo = new THREE.BoxGeometry(0.28, 0.78, 0.28);
    const leftLeg = new THREE.Group();
    leftLeg.position.set(-0.18, 0.78, 0);
    const leftLegMesh = new THREE.Mesh(legGeo, pantsMat);
    leftLegMesh.position.y = -0.39;
    leftLegMesh.castShadow = true;
    const leftShoe = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.14, 0.38), shoeMat);
    leftShoe.position.set(0, -0.74, 0.05);
    leftLeg.add(leftLegMesh, leftShoe);

    const rightLeg = new THREE.Group();
    rightLeg.position.set(0.18, 0.78, 0);
    const rightLegMesh = new THREE.Mesh(legGeo, pantsMat);
    rightLegMesh.position.y = -0.39;
    rightLegMesh.castShadow = true;
    const rightShoe = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.14, 0.38), shoeMat);
    rightShoe.position.set(0, -0.74, 0.05);
    rightLeg.add(rightLegMesh, rightShoe);

    limbs.leftLeg = leftLeg;
    limbs.rightLeg = rightLeg;

    // Torse + bande néon
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.92, 0.42), jacketMat);
    torso.position.y = 1.24;
    torso.castShadow = true;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.88, 0.44), accentMat);
    stripe.position.y = 1.24;

    // Bras
    const armGeo = new THREE.BoxGeometry(0.22, 0.76, 0.22);
    const leftArm = new THREE.Group();
    leftArm.position.set(-0.52, 1.62, 0);
    const leftArmMesh = new THREE.Mesh(armGeo, jacketMat);
    leftArmMesh.position.y = -0.34;
    leftArmMesh.castShadow = true;
    const leftHand = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.18), skinMat);
    leftHand.position.y = -0.76;
    leftArm.add(leftArmMesh, leftHand);

    const rightArm = new THREE.Group();
    rightArm.position.set(0.52, 1.62, 0);
    const rightArmMesh = new THREE.Mesh(armGeo, jacketMat);
    rightArmMesh.position.y = -0.34;
    rightArmMesh.castShadow = true;
    const rightHand = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.18), skinMat);
    rightHand.position.y = -0.76;
    rightArm.add(rightArmMesh, rightHand);

    limbs.leftArm = leftArm;
    limbs.rightArm = rightArm;

    // Tête + Yeux
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.56, 0.54), skinMat);
    head.position.y = 2.02;
    head.castShadow = true;

    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.09, 0.04), eyeMat);
    eyeL.position.set(-0.12, 2.04, 0.27);
    const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.09, 0.04), eyeMat);
    eyeR.position.set(0.12, 2.04, 0.27);

    // Coiffure / Hijab stylisé
    if (av.headStyle === "hijab") {
      const scarfMat = new THREE.MeshStandardMaterial({ color: av.accent, roughness: 0.5 });
      const topWrap = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.34, 0.62), scarfMat);
      topWrap.position.set(0, 2.18, -0.02);
      const backWrap = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.62, 0.26), scarfMat);
      backWrap.position.set(0, 1.88, -0.2);
      group.add(topWrap, backWrap);
    } else if (av.headStyle === "long") {
      const topH = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.22, 0.58), hairMat);
      topH.position.set(0, 2.24, -0.01);
      const backH = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.68, 0.20), hairMat);
      backH.position.set(0, 1.88, -0.22);
      group.add(topH, backH);
    } else if (av.headStyle === "bob") {
      const topH = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.22, 0.58), hairMat);
      topH.position.set(0, 2.24, 0);
      const sideH = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.42, 0.30), hairMat);
      sideH.position.set(0, 1.98, -0.14);
      group.add(topH, sideH);
    } else {
      const topH = new THREE.Mesh(new THREE.BoxGeometry(0.59, 0.20, 0.56), hairMat);
      topH.position.set(0, 2.25, -0.01);
      group.add(topH);
      if (av.headStyle === "spiky") {
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.25, 4), hairMat);
        spike.position.set(0, 2.42, 0.05);
        group.add(spike);
      }
    }

    // Accessoire personnalisé
    if (av.accessory === "visor") {
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.14, 0.10), accentMat);
      visor.position.set(0, 2.05, 0.28);
      group.add(visor);
    } else if (av.accessory === "glasses") {
      const frameMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.7, roughness: 0.2 });
      const gL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.05), frameMat);
      gL.position.set(-0.13, 2.04, 0.28);
      const gR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.05), frameMat);
      gR.position.set(0.13, 2.04, 0.28);
      group.add(gL, gR);
    } else if (av.accessory === "headphones") {
      const hpMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.3 });
      const arc = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.04, 8, 16, Math.PI), hpMat);
      arc.position.set(0, 2.10, 0);
      const earL = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 12), hpMat);
      earL.rotation.z = Math.PI / 2;
      earL.position.set(-0.32, 2.02, 0);
      const earR = earL.clone();
      earR.position.set(0.32, 2.02, 0);
      group.add(arc, earL, earR);
    } else if (av.accessory === "crown") {
      const goldMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xd97706, emissiveIntensity: 0.3, metalness: 0.8, roughness: 0.2 });
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.20, 0.18, 6), goldMat);
      crown.position.set(0, 2.42, 0);
      group.add(crown);
    } else if (av.accessory === "antenna") {
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.35, 8), accentMat);
      stem.position.set(0, 2.48, 0);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 12), accentMat);
      bulb.position.set(0, 2.66, 0);
      group.add(stem, bulb);
    } else if (av.accessory === "cap") {
      const capMat = new THREE.MeshStandardMaterial({ color: av.jacket, roughness: 0.4 });
      const dome = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.14, 0.60), capMat);
      dome.position.set(0, 2.34, 0);
      const brim = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.05, 0.30), accentMat);
      brim.position.set(0, 2.28, 0.34);
      group.add(dome, brim);
    }

    // Nom & Personnalité au-dessus de la tête
    const label = makeTextSprite(
      `${student.prenom} ${student.nom}`,
      `${student.personality.badge} ${student.personality.titre}`,
      "rgba(15, 23, 42, 0.88)",
      "#" + av.accent.toString(16).padStart(6, "0"),
      540,
      140
    );
    label.position.set(0, 3.25, 0);
    label.scale.set(3.4, 0.9, 1);

    group.add(leftLeg, rightLeg, torso, stripe, leftArm, rightArm, head, eyeL, eyeR, label);
    return { group, limbs };
  }

  // Prévisualisation 3D dans l'écran de choix d'étudiant
  let previewRenderer = null;
  let previewAnim = null;
  function renderPreview(canvas, student) {
    if (previewAnim) cancelAnimationFrame(previewAnim);
    if (!previewRenderer) {
      previewRenderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
      previewRenderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    }
    previewRenderer.setSize(canvas.clientWidth || 260, canvas.clientHeight || 260, false);

    const pScene = new THREE.Scene();
    const pCam = new THREE.PerspectiveCamera(40, (canvas.clientWidth || 260) / (canvas.clientHeight || 260), 0.1, 50);
    pCam.position.set(0, 1.75, 4.6);
    pCam.lookAt(0, 1.35, 0);

    pScene.add(new THREE.AmbientLight(0xffffff, 0.8));
    const dir = new THREE.DirectionalLight(0xffffff, 1.0);
    dir.position.set(3, 5, 4);
    pScene.add(dir);

    const { group } = buildAvatar(student);
    // Retirer le grand sprite nom dans le mini-aperçu
    group.children = group.children.filter(c => !(c instanceof THREE.Sprite));
    pScene.add(group);

    // Socle néon
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(1.0, 1.1, 0.12, 24),
      new THREE.MeshStandardMaterial({ color: student.avatar.accent, emissive: student.avatar.accent, emissiveIntensity: 0.35 })
    );
    disc.position.y = -0.06;
    pScene.add(disc);

    function loop() {
      previewAnim = requestAnimationFrame(loop);
      group.rotation.y += 0.015;
      previewRenderer.render(pScene, pCam);
    }
    loop();
  }

  function stopPreview() {
    if (previewAnim) {
      cancelAnimationFrame(previewAnim);
      previewAnim = null;
    }
  }

  function buildStreetScene() {
    streetGroup = new THREE.Group();
    scene.add(streetGroup);

    // Sol / Avenue ("Chari3")
    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(10, 130),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 })
    );
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0, -52);
    road.receiveShadow = true;
    streetGroup.add(road);

    // Trottoirs gauche et droit
    const sidewalkMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 });
    [-8.5, 8.5].forEach(sx => {
      const sw = new THREE.Mesh(new THREE.BoxGeometry(7, 0.18, 130), sidewalkMat);
      sw.position.set(sx, 0.09, -52);
      sw.receiveShadow = true;
      streetGroup.add(sw);
    });

    // Pelouse / Sol extérieur
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(140, 170),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 1 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, -0.02, -52);
    streetGroup.add(ground);

    // Lignes blanches pointillées au centre de la rue
    const lineMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    for (let z = 6; z >= -112; z -= 6) {
      const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 2.8), lineMat);
      dash.rotation.x = -Math.PI / 2;
      dash.position.set(0, 0.02, z);
      streetGroup.add(dash);
    }

    // Panneau d'entrée de l'Avenue
    const archMat = new THREE.MeshStandardMaterial({ color: 0x4f46e5, emissive: 0x4f46e5, emissiveIntensity: 0.4 });
    const pL = new THREE.Mesh(new THREE.BoxGeometry(0.5, 5.2, 0.5), archMat);
    pL.position.set(-5.2, 2.6, 4);
    const pR = pL.clone();
    pR.position.set(5.2, 2.6, 4);
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(11.2, 0.6, 0.6), archMat);
    topBar.position.set(0, 5.3, 4);
    const sign = makeTextSprite("AVENUE DU RAG — EST SAFI", "6 Portes • QCM + TP Python Colab", "rgba(30,27,75,0.95)", "#818cf8", 640, 140);
    sign.position.set(0, 6.4, 4);
    sign.scale.set(6.4, 1.4, 1);
    streetGroup.add(pL, pR, topBar, sign);

    // Lampadaires et arbres le long de la rue
    for (let z = -2; z >= -106; z -= 18) {
      [-5.3, 5.3].forEach(lx => {
        const pole = new THREE.Mesh(
          new THREE.CylinderGeometry(0.08, 0.1, 4.2, 8),
          new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.7 })
        );
        pole.position.set(lx, 2.1, z);
        const bulb = new THREE.Mesh(
          new THREE.SphereGeometry(0.22, 12, 12),
          new THREE.MeshBasicMaterial({ color: 0xfef08a })
        );
        bulb.position.set(lx, 4.3, z);
        streetGroup.add(pole, bulb);
      });
    }

    // 6 Bâtiments & Portes des chapitres
    doorObjects = [];
    CHAPTER_SPOTS.forEach((spot, idx) => {
      const ch = chaptersRef[idx];
      const bGroup = new THREE.Group();
      bGroup.position.set(spot.x, 0, spot.z);

      const dirToRoad = spot.side === "left" ? 1 : -1;

      // Corps du bâtiment
      const bMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 });
      const building = new THREE.Mesh(new THREE.BoxGeometry(7.2, 6.5, 9.5), bMat);
      building.position.set(-dirToRoad * 1.6, 3.25, 0);
      building.castShadow = true;
      building.receiveShadow = true;
      bGroup.add(building);

      // Bandeau lumineux sur le toit
      const trimMat = new THREE.MeshStandardMaterial({ color: ch.color, emissive: ch.color, emissiveIntensity: 0.6 });
      const roofTrim = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.35, 9.7), trimMat);
      roofTrim.position.set(-dirToRoad * 1.6, 6.55, 0);
      bGroup.add(roofTrim);

      // Cadre de la porte face à la rue
      const doorX = dirToRoad * 2.05;
      const frame = new THREE.Mesh(
        new THREE.BoxGeometry(0.45, 3.6, 2.8),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3 })
      );
      frame.position.set(doorX, 1.8, 0);
      bGroup.add(frame);

      // Panneau de porte (animé selon état)
      const doorMat = new THREE.MeshStandardMaterial({ color: ch.color, emissive: ch.color, emissiveIntensity: 0.35, roughness: 0.3 });
      const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.2, 2.2), doorMat);
      doorPanel.position.set(doorX + dirToRoad * 0.16, 1.7, 0);
      bGroup.add(doorPanel);

      // Barrière rouge si verrouillée
      const barrierMat = new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.75 });
      const barrier = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.1, 2.4), barrierMat);
      barrier.position.set(doorX + dirToRoad * 0.25, 1.7, 0);
      bGroup.add(barrier);

      // Anneau lumineux sur le trottoir devant la porte
      const ringGeo = new THREE.RingGeometry(1.0, 1.35, 32);
      const ringMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(doorX + dirToRoad * 1.7, 0.20, 0);
      bGroup.add(ring);

      // Panneau titre au-dessus de la porte
      const signSpr = makeTextSprite(
        `PORTE ${ch.id} — ${ch.shortTitle}`,
        ch.subtitle.slice(0, 42) + (ch.subtitle.length > 42 ? "…" : ""),
        "rgba(15, 23, 42, 0.95)",
        ch.accentHex,
        620,
        150
      );
      signSpr.position.set(doorX + dirToRoad * 0.4, 4.7, 0);
      signSpr.scale.set(4.8, 1.2, 1);
      bGroup.add(signSpr);

      streetGroup.add(bGroup);

      doorObjects.push({
        type: "chapter",
        id: ch.id,
        chapter: ch,
        doorPanel,
        doorMat,
        barrier,
        ring,
        ringMat,
        worldPos: new THREE.Vector3(spot.x + doorX + dirToRoad * 1.7, 0, spot.z)
      });
    });
  }

  function buildInteriorScene() {
    interiorGroup = new THREE.Group();
    interiorGroup.visible = false;
    scene.add(interiorGroup);

    // Sol de la salle du chapitre
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(20, 18),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5 })
    );
    floor.rotation.x = -Math.PI / 2;
    interiorGroup.add(floor);

    const grid = new THREE.GridHelper(20, 20, 0x38bdf8, 0x1e293b);
    grid.position.y = 0.02;
    interiorGroup.add(grid);

    // Murs
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(20, 6, 0.5), wallMat);
    backWall.position.set(0, 3, -9);
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.5, 6, 18), wallMat);
    leftWall.position.set(-10, 3, 0);
    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.5, 6, 18), wallMat);
    rightWall.position.set(10, 3, 0);
    interiorGroup.add(backWall, leftWall, rightWall);

    // Bannière centrale du chapitre (mise à jour dynamiquement)
    const banner = makeTextSprite("CHAPITRE", "Réussissez le QCM puis le TP Colab", "rgba(15,23,42,0.95)", "#818cf8", 680, 150);
    banner.position.set(0, 4.9, -8.2);
    banner.scale.set(6.8, 1.5, 1);
    banner.name = "interiorBanner";
    interiorGroup.add(banner);

    // SOUS-PORTE 1 : QCM (Gauche)
    const qcmFrame = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.6, 0.4), new THREE.MeshStandardMaterial({ color: 0x0f172a }));
    qcmFrame.position.set(-4.5, 1.8, -8.5);
    const qcmPanelMat = new THREE.MeshStandardMaterial({ color: 0x3b82f6, emissive: 0x3b82f6, emissiveIntensity: 0.45 });
    const qcmPanel = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3.2, 0.2), qcmPanelMat);
    qcmPanel.position.set(-4.5, 1.7, -8.3);
    const qcmRingMat = new THREE.MeshBasicMaterial({ color: 0x60a5fa, side: THREE.DoubleSide });
    const qcmRing = new THREE.Mesh(new THREE.RingGeometry(1.0, 1.35, 32), qcmRingMat);
    qcmRing.rotation.x = -Math.PI / 2;
    qcmRing.position.set(-4.5, 0.05, -6.2);
    const qcmSpr = makeTextSprite("SOUS-PORTE 1 : QCM", "Validez le quiz du chapitre", "rgba(30,58,138,0.92)", "#60a5fa", 520, 140);
    qcmSpr.position.set(-4.5, 4.2, -8.0);
    qcmSpr.scale.set(4.4, 1.15, 1);
    interiorGroup.add(qcmFrame, qcmPanel, qcmRing, qcmSpr);

    // SOUS-PORTE 2 : TP COLAB (Droite)
    const tpFrame = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.6, 0.4), new THREE.MeshStandardMaterial({ color: 0x0f172a }));
    tpFrame.position.set(4.5, 1.8, -8.5);
    const tpPanelMat = new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x10b981, emissiveIntensity: 0.45 });
    const tpPanel = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3.2, 0.2), tpPanelMat);
    tpPanel.position.set(4.5, 1.7, -8.3);
    const tpBarrierMat = new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.78 });
    const tpBarrier = new THREE.Mesh(new THREE.BoxGeometry(2.8, 3.2, 0.35), tpBarrierMat);
    tpBarrier.position.set(4.5, 1.7, -8.15);
    const tpRingMat = new THREE.MeshBasicMaterial({ color: 0x34d399, side: THREE.DoubleSide });
    const tpRing = new THREE.Mesh(new THREE.RingGeometry(1.0, 1.35, 32), tpRingMat);
    tpRing.rotation.x = -Math.PI / 2;
    tpRing.position.set(4.5, 0.05, -6.2);
    const tpSpr = makeTextSprite("SOUS-PORTE 2 : TP COLAB", "Code Python exécutable", "rgba(6,78,59,0.92)", "#34d399", 520, 140);
    tpSpr.position.set(4.5, 4.2, -8.0);
    tpSpr.scale.set(4.4, 1.15, 1);
    interiorGroup.add(tpFrame, tpPanel, tpBarrier, tpRing, tpSpr);

    // PORTE DE SORTIE (Arrière)
    const exitRing = new THREE.Mesh(new THREE.RingGeometry(1.0, 1.3, 32), new THREE.MeshBasicMaterial({ color: 0xfbbf24, side: THREE.DoubleSide }));
    exitRing.rotation.x = -Math.PI / 2;
    exitRing.position.set(0, 0.05, 6.2);
    const exitSpr = makeTextSprite("← RETOUR À LA RUE", "Appuyez sur [E] ou Échap", "rgba(120,53,15,0.92)", "#fbbf24", 480, 130);
    exitSpr.position.set(0, 2.2, 7.2);
    exitSpr.scale.set(3.8, 1.0, 1);
    interiorGroup.add(exitRing, exitSpr);

    interiorGroup.userData = { qcmPanelMat, qcmRingMat, tpPanelMat, tpBarrier, tpRingMat };
  }

  function refreshDoorStates() {
    // Mettre à jour les portes de la rue
    doorObjects.forEach(d => {
      if (d.type !== "chapter") return;
      const st = progressRef[d.id] || { unlocked: d.id === 1, qcmDone: false, tpDone: false };
      const unlocked = st.unlocked || d.id === 1;
      const completed = st.qcmDone && st.tpDone;

      d.barrier.visible = !unlocked;
      if (completed) {
        d.ringMat.color.setHex(0xfbbf24); // Or : chapitre terminé
        d.doorMat.emissiveIntensity = 0.7;
      } else if (unlocked) {
        d.ringMat.color.setHex(0x22d3ee); // Cyan : ouvert
        d.doorMat.emissiveIntensity = 0.45;
      } else {
        d.ringMat.color.setHex(0xef4444); // Rouge : verrouillé
        d.doorMat.emissiveIntensity = 0.1;
      }
    });

    // Mettre à jour l'intérieur si actif
    if (mode === "interior" && interiorGroup.userData) {
      const st = progressRef[currentChapterId] || { qcmDone: false, tpDone: false };
      const ud = interiorGroup.userData;
      ud.qcmRingMat.color.setHex(st.qcmDone ? 0xfbbf24 : 0x60a5fa);
      ud.tpBarrier.visible = !st.qcmDone;
      ud.tpRingMat.color.setHex(st.tpDone ? 0xfbbf24 : st.qcmDone ? 0x34d399 : 0xef4444);
    }
  }

  function enterStreet(teleportToChapterId) {
    mode = "street";
    streetGroup.visible = true;
    interiorGroup.visible = false;
    if (teleportToChapterId) {
      const spot = CHAPTER_SPOTS.find(s => s.id === teleportToChapterId);
      if (spot) {
        const offsetX = spot.side === "left" ? 5.2 : -5.2;
        playerGroup.position.set(spot.x + offsetX, 0, spot.z);
        playerGroup.rotation.y = spot.side === "left" ? -Math.PI / 2 : Math.PI / 2;
      }
    } else {
      playerGroup.position.set(0, 0, 2);
      playerGroup.rotation.y = Math.PI;
    }
    refreshDoorStates();
  }

  function enterInterior(chapterId) {
    currentChapterId = chapterId;
    mode = "interior";
    streetGroup.visible = false;
    interiorGroup.visible = true;

    const ch = chaptersRef.find(c => c.id === chapterId);
    const oldBanner = interiorGroup.getObjectByName("interiorBanner");
    if (oldBanner && ch) {
      interiorGroup.remove(oldBanner);
      const nb = makeTextSprite(
        `CHAPITRE ${ch.id} : ${ch.title}`,
        "1) Passez le QCM à gauche  →  2) Débloquez le TP Colab à droite",
        "rgba(15,23,42,0.95)",
        ch.accentHex,
        740,
        150
      );
      nb.position.set(0, 4.9, -8.2);
      nb.scale.set(7.2, 1.45, 1);
      nb.name = "interiorBanner";
      interiorGroup.add(nb);
    }

    playerGroup.position.set(0, 0, 3.8);
    playerGroup.rotation.y = Math.PI;
    refreshDoorStates();
  }

  function init(canvas, student, chapters, progress, callbacks) {
    stopPreview();
    chaptersRef = chapters;
    progressRef = progress;
    currentStudent = student;
    onPromptChange = callbacks.onPromptChange;
    onInteract = callbacks.onInteract;

    if (animId) cancelAnimationFrame(animId);
    if (renderer) renderer.dispose();

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x090d1a);
    scene.fog = new THREE.FogExp2(0x090d1a, 0.011);

    camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 220);
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;

    // Lumières
    scene.add(new THREE.AmbientLight(0xdbeafe, 0.72));
    const sun = new THREE.DirectionalLight(0xffffff, 0.95);
    sun.position.set(18, 35, 20);
    sun.castShadow = true;
    scene.add(sun);

    buildStreetScene();
    buildInteriorScene();

    const avBuilt = buildAvatar(student);
    playerGroup = avBuilt.group;
    playerLimbs = avBuilt.limbs;
    scene.add(playerGroup);

    enterStreet(null);

    clock = new THREE.Clock();

    window.addEventListener("resize", handleResize);
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);

    animate();
  }

  function handleResize() {
    if (!renderer || !camera) return;
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  }

  function handleKeyDown(e) {
    keys[e.code] = true;
    if ((e.code === "KeyE" || e.code === "Enter" || e.code === "Space") && !isModalOpen()) {
      if (nearestInteractable && onInteract) {
        onInteract(nearestInteractable);
      }
    }
    if (e.code === "Escape" && !isModalOpen() && mode === "interior") {
      enterStreet(currentChapterId);
    }
  }

  function handleKeyUp(e) {
    keys[e.code] = false;
  }

  function isModalOpen() {
    return document.body.classList.contains("modal-open");
  }

  function animate() {
    animId = requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;

    // Mouvement du personnage
    let moveX = touchInput.x;
    let moveZ = touchInput.z;
    if (!isModalOpen()) {
      if (keys["KeyW"] || keys["KeyZ"] || keys["ArrowUp"]) moveZ -= 1;
      if (keys["KeyS"] || keys["ArrowDown"]) moveZ += 1;
      if (keys["KeyA"] || keys["KeyQ"] || keys["ArrowLeft"]) moveX -= 1;
      if (keys["KeyD"] || keys["ArrowRight"]) moveX += 1;
    }

    const moving = Math.hypot(moveX, moveZ) > 0.05;
    if (moving) {
      const len = Math.hypot(moveX, moveZ);
      const speed = 10.5;
      const vx = (moveX / len) * speed * dt;
      const vz = (moveZ / len) * speed * dt;

      playerGroup.position.x += vx;
      playerGroup.position.z += vz;

      // Limites selon le mode
      if (mode === "street") {
        playerGroup.position.x = Math.max(-6.8, Math.min(6.8, playerGroup.position.x));
        playerGroup.position.z = Math.max(-108, Math.min(8, playerGroup.position.z));
      } else {
        playerGroup.position.x = Math.max(-8.2, Math.min(8.2, playerGroup.position.x));
        playerGroup.position.z = Math.max(-7.2, Math.min(7.2, playerGroup.position.z));
      }

      const targetAngle = Math.atan2(vx, vz);
      playerGroup.rotation.y = targetAngle;

      // Animation marche bras/jambes
      const swing = Math.sin(t * 11) * 0.65;
      playerLimbs.leftLeg.rotation.x = swing;
      playerLimbs.rightLeg.rotation.x = -swing;
      playerLimbs.leftArm.rotation.x = -swing * 0.8;
      playerLimbs.rightArm.rotation.x = swing * 0.8;
    } else {
      playerLimbs.leftLeg.rotation.x *= 0.8;
      playerLimbs.rightLeg.rotation.x *= 0.8;
      playerLimbs.leftArm.rotation.x *= 0.8;
      playerLimbs.rightArm.rotation.x *= 0.8;
    }

    // Caméra 3e personne fluide
    const camTargetPos = mode === "street"
      ? new THREE.Vector3(playerGroup.position.x * 0.6, 5.8, playerGroup.position.z + 10.2)
      : new THREE.Vector3(playerGroup.position.x * 0.5, 5.2, playerGroup.position.z + 8.5);
    camera.position.lerp(camTargetPos, 0.1);
    camera.lookAt(playerGroup.position.x, 1.8, playerGroup.position.z - 2.5);

    // Détection proximité avec les portes
    let found = null;
    if (mode === "street") {
      for (const d of doorObjects) {
        const dist = playerGroup.position.distanceTo(d.worldPos);
        if (dist < 3.6) {
          const st = progressRef[d.id] || { unlocked: d.id === 1 };
          found = {
            type: "chapter",
            chapterId: d.id,
            unlocked: st.unlocked || d.id === 1,
            label: (st.unlocked || d.id === 1)
              ? `Appuyez sur [E] pour entrer — Porte ${d.id} : ${d.chapter.title}`
              : `🔒 Porte ${d.id} verrouillée ! Terminez d'abord le Chapitre ${d.id - 1}.`
          };
          break;
        }
      }
    } else {
      const p = playerGroup.position;
      const st = progressRef[currentChapterId] || { qcmDone: false, tpDone: false };
      if (Math.hypot(p.x - (-4.5), p.z - (-6.2)) < 3.0) {
        found = {
          type: "qcm",
          chapterId: currentChapterId,
          unlocked: true,
          label: `Appuyez sur [E] pour ouvrir le QCM — Chapitre ${currentChapterId}`
        };
      } else if (Math.hypot(p.x - 4.5, p.z - (-6.2)) < 3.0) {
        found = {
          type: "tp",
          chapterId: currentChapterId,
          unlocked: st.qcmDone,
          label: st.qcmDone
            ? `Appuyez sur [E] pour ouvrir le TP Colab — Chapitre ${currentChapterId}`
            : `🔒 Sous-porte TP verrouillée ! Réussissez d'abord le QCM à gauche.`
        };
      } else if (Math.hypot(p.x - 0, p.z - 6.2) < 2.8) {
        found = {
          type: "exit",
          chapterId: currentChapterId,
          unlocked: true,
          label: "Appuyez sur [E] pour sortir vers l'Avenue du RAG"
        };
      }
    }

    if (JSON.stringify(found) !== JSON.stringify(nearestInteractable)) {
      nearestInteractable = found;
      if (onPromptChange) onPromptChange(found);
    }

    renderer.render(scene, camera);
  }

  return {
    renderPreview,
    stopPreview,
    init,
    enterStreet,
    enterInterior,
    refreshDoorStates,
    setProgress(p) {
      progressRef = p;
      refreshDoorStates();
    },
    setTouchMove(x, z) {
      touchInput.x = x;
      touchInput.z = z;
    },
    triggerInteract() {
      if (nearestInteractable && onInteract) onInteract(nearestInteractable);
    },
    getMode() { return mode; },
    getCurrentChapterId() { return currentChapterId; }
  };
})();
