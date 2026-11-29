export type Language = 'en' | 'fr';

export interface Translations {
  appSubtitle: string;
  securityBadge: string;
  tabs: {
    create: string;
    join: string;
    local: string;
  };
  home: {
    displayName: string;
    hostPlaceholder: string;
    guestPlaceholder: string;
    hostDesc: string;
    createRoomBtn: string;
    roomCode: string;
    passphrase: string;
    joinRoomBtn: string;
    playersCount: string;
    specialCardsToggle: string;
    startLocalBtn: string;
    openRulesBtn: string;
    invalidName: string;
    invalidCode: string;
    invalidPassphrase: string;
    resumeTitle: string;
    resumeBtn: string;
    deleteSaveBtn: string;
    savedOnlineTag: string;
    savedLocalTag: string;
  };
  install: {
    title: string;
    oneClickDesc: string;
    iosSteps: string;
    installBtn: string;
  };
  connecting: {
    approvalTitle: string;
    deniedTitle: string;
    connectingTitle: string;
    defaultMsg: string;
    backHome: string;
  };
  lobby: {
    encryptedInvite: string;
    locked: string;
    open: string;
    copyInvite: string;
    copied: string;
    shareInvite: string;
    showQr: string;
    hideQr: string;
    scanQrHint: string;
    waitingRoom: string;
    roster: string;
    hostBadge: string;
    rulesHeader: string;
    specialCardsLabel: string;
    specialCardsDesc: string;
    rowClearLabel: string;
    rowClearDesc: string;
    noDoubleLabel: string;
    noDoubleDesc: string;
    targetScore: string;
    turnTimer: string;
    off: string;
    waitingFriend: string;
    dealRound1: string;
    waitingHostStart: string;
  };
  game: {
    roundShort: string;
    pts: string;
    table: string;
    total: string;
    deck: string;
    discard: string;
    holding: string;
    clearedShort: string;
    shieldBadge: string;
    colPrefix: string;
    close: string;
    discardAndFlip: string;
    donePeeking: string;
    skipAction: string;
    helperOn: string;
    helperOff: string;
    passDeviceTo: string;
    showMyCards: string;
    gameOver: string;
    roundComplete: string;
    doublePenaltyBadge: string;
    shieldedBadge: string;
    dealNextRound: string;
    exit: string;
    swapOpponentTitle: string;
    opponentBoardTitle: string;
    zoomHint: string;
    allBoards: string;
    singleZoom: string;
    playingNow: string;
    yourTurnBadge: string;
    youBadge: string;
    chatTitle: string;
    chatPlaceholder: string;
    chatEmpty: string;
    chatSend: string;
    reactions: {
      fire: string;
      devil: string;
      cry: string;
      gg: string;
      ice: string;
      bolt: string;
    };
    prompts: {
      flipInitial: (remaining: number, round: number) => string;
      waitingOthersFlip: string;
      opponentTurn: (name: string) => string;
      drawStep: string;
      decideDeck: string;
      decideDiscard: string;
      flipAfterDiscard: string;
      swapOwn: string;
      swapTarget: string;
      peekChoose: (remaining: number) => string;
      peekDone: string;
      freezeChoose: string;
    };
    helperTips: {
      initialFlip: string;
      drawLowDiscard: (val: number) => string;
      drawGeneral: string;
      holdingLow: (val: number) => string;
      holdingMid: (val: number) => string;
      holdingHigh: (val: number) => string;
      holdingAction: string;
      flipAfterDiscard: string;
      swapOwn: string;
      swapTarget: string;
      peek: string;
      freeze: string;
      waiting: string;
    };
    cardActions: {
      wildcard: string;
      swap: string;
      peek: string;
      freeze: string;
    };
  };
  rules: {
    title: string;
    goalHeading: string;
    goalText: (target: number) => string;
    step1Title: string;
    step1Desc: string;
    step2Title: string;
    step2Desc: string;
    step3Title: string;
    step3Desc: string;
    step3RowBonus: string;
    step4Title: string;
    step4Desc: string;
    step4Double: string;
    step4NoDouble: string;
    colorsHeading: string;
    colorIndigo: string;
    colorCyan: string;
    colorEmerald: string;
    colorAmber: string;
    colorCrimson: string;
    specialHeading: string;
    wildTitle: string;
    wildDesc: string;
    swapTitle: string;
    swapDesc: string;
    peekTitle: string;
    peekDesc: string;
    freezeTitle: string;
    freezeDesc: string;
    proTipsHeading: string;
    proTip1: string;
    proTip2: string;
    proTip3: string;
  };
}

export const TRANSLATIONS: Record<Language, Translations> = {
  en: {
    appSubtitle: 'Private P2P Card Table',
    securityBadge: '100% Free · Zero APIs · Encrypted P2P + Host Approval',
    tabs: {
      create: 'Host Online',
      join: 'Join Room',
      local: 'Same Device',
    },
    home: {
      displayName: 'Your Display Name',
      hostPlaceholder: 'e.g. Alex',
      guestPlaceholder: 'e.g. Sam',
      hostDesc:
        'Generates a private encrypted room with a QR invite link. Every joining player waits for your explicit Approve click before entering.',
      createRoomBtn: 'Create Private Room',
      roomCode: 'Room Code',
      passphrase: 'Passphrase',
      joinRoomBtn: 'Request to Join Room',
      playersCount: 'Players',
      specialCardsToggle: 'Skyjojo+ Special Action Cards',
      startLocalBtn: 'Start Pass-and-Play',
      openRulesBtn: 'Rules & Helper Guide',
      invalidName: 'Enter a valid display name.',
      invalidCode: 'Room code must be 4–12 letters or digits.',
      invalidPassphrase: 'Passphrase must be at least 4 characters.',
      resumeTitle: 'Resume Saved Match',
      resumeBtn: 'Resume',
      deleteSaveBtn: 'Clear',
      savedOnlineTag: 'Online Room',
      savedLocalTag: 'Same Device',
    },
    install: {
      title: 'Install Skyjojo App',
      oneClickDesc: 'Add to your screen in 1 click for full-screen play.',
      iosSteps: 'Tap Share (□↑) in Safari, then "Add to Home Screen".',
      installBtn: 'Install',
    },
    connecting: {
      approvalTitle: 'Host Approval Required',
      deniedTitle: 'Access Denied',
      connectingTitle: 'Connecting Securely...',
      defaultMsg: 'Establishing encrypted WebRTC peer connection...',
      backHome: 'Back to Home',
    },
    lobby: {
      encryptedInvite: 'Encrypted Room Invite',
      locked: 'Locked',
      open: 'Open',
      copyInvite: 'Copy Link',
      copied: 'Copied!',
      shareInvite: 'Share Invite',
      showQr: 'Show QR Code',
      hideQr: 'Hide QR',
      scanQrHint: 'Scan with iPhone / iPad Camera',
      waitingRoom: 'Waiting Room — Approve to Join',
      roster: 'Table Roster',
      hostBadge: 'Host',
      rulesHeader: 'Game Rules & Skyjojo+ Options',
      specialCardsLabel: 'Special Action Cards',
      specialCardsDesc: 'Wildcard ★, Swap ⇄, Peek 👁, Freeze Shield 🛡',
      rowClearLabel: 'Row Clear Bonus',
      rowClearDesc: '4 matching face-up cards in a row also clear!',
      noDoubleLabel: 'Relaxed Ending (No 2× Penalty)',
      noDoubleDesc: 'Disable doubling when going out without lowest score',
      targetScore: 'Target Score',
      turnTimer: 'Turn Timer',
      off: 'Off',
      waitingFriend: 'Waiting for at least 1 friend to join...',
      dealRound1: 'Deal Round 1',
      waitingHostStart: 'Waiting for the host to start the game...',
    },
    game: {
      roundShort: 'Round ',
      pts: 'pts',
      table: 'Table',
      total: 'Total',
      deck: 'Deck',
      discard: 'Discard',
      holding: 'Holding',
      clearedShort: 'CLR',
      shieldBadge: 'Shield',
      colPrefix: 'Col',
      close: 'Close',
      discardAndFlip: 'Discard & Flip a Card',
      donePeeking: 'Done Peeking',
      skipAction: 'Skip Action',
      helperOn: 'Tips On',
      helperOff: 'Tips Off',
      passDeviceTo: 'Pass Device To',
      showMyCards: 'Show My Cards',
      gameOver: 'Game Over!',
      roundComplete: 'Round Complete',
      doublePenaltyBadge: '2× PENALTY',
      shieldedBadge: 'SHIELDED',
      dealNextRound: 'Deal Next Round',
      exit: 'Exit',
      swapOpponentTitle: 'Tap a card to swap from',
      opponentBoardTitle: 'Board',
      zoomHint: 'Zoom',
      allBoards: 'All Boards',
      singleZoom: 'Focus',
      playingNow: 'Playing',
      yourTurnBadge: 'YOUR TURN',
      youBadge: 'YOU',
      chatTitle: 'Table Chat & Brags',
      chatPlaceholder: 'Write a quick message...',
      chatEmpty: 'Tap a quick brag above or say hi!',
      chatSend: 'Send',
      reactions: {
        fire: '🔥 Nice clear!',
        devil: '😈 Watch out!',
        cry: '😭 Nooo!',
        gg: '🎉 GG!',
        ice: '🥶 Shielded!',
        bolt: '⚡ Your move!',
      },
      prompts: {
        flipInitial: (rem, round) =>
          `Flip ${rem} face-down card${rem > 1 ? 's' : ''} to start Round ${round}`,
        waitingOthersFlip: 'Waiting for other players to flip 2 cards...',
        opponentTurn: (name) => `${name}'s turn`,
        drawStep: 'Your turn! Draw from Deck or take Discard.',
        decideDeck: 'Tap a grid card to swap, or Discard & Flip.',
        decideDiscard: 'Tap any card in your grid to replace it.',
        flipAfterDiscard: 'Tap a face-down card to reveal it.',
        swapOwn: 'SWAP (1/2): Tap one of YOUR cards to trade.',
        swapTarget: 'SWAP (2/2): Tap an opponent card to trade with.',
        peekChoose: (rem) => `PEEK (${rem} left): Tap a face-down card, or tap Done.`,
        peekDone: 'PEEK complete — tap Done Peeking to end turn.',
        freezeChoose: 'FREEZE SHIELD: Tap any card or column header to lock that column.',
      },
      helperTips: {
        initialFlip: 'Tip: Flip 2 cards anywhere — highest opening sum goes first.',
        drawLowDiscard: (val) =>
          `Tip: Discard has a great ${val}! Take it to replace a high or hidden card.`,
        drawGeneral: 'Tip: Draw from Deck unless the Discard card improves your grid or completes a column.',
        holdingLow: (val) =>
          `Tip: Nice ${val}! Replace your highest visible card (or a hidden slot).`,
        holdingMid: (val) =>
          `Tip: ${val} is solid — replace a higher card (7–12) or build a matching column.`,
        holdingHigh: (val) =>
          `Tip: ${val} is high! Consider "Discard & Flip" unless it completes a 3-card column clear.`,
        holdingAction:
          'Tip: Place this Special Card in your grid to trigger its power immediately!',
        flipAfterDiscard: 'Tip: Flip a hidden card in a column you are trying to clear.',
        swapOwn: 'Tip: Pick your highest card (9–12) to hand it to an opponent!',
        swapTarget: 'Tip: Tap an opponent pill above and steal their lowest visible card!',
        peek: 'Tip: Secretly inspect up to 2 hidden cards so you know which ones to swap later.',
        freeze: 'Tip: Shield a column with low cards (and keeping this card blocks 2× Penalty!).',
        waiting: 'Tip: Watch what opponents discard to guess which columns they are building.',
      },
      cardActions: {
        wildcard: 'WILD',
        swap: 'SWAP',
        peek: 'PEEK',
        freeze: 'SHIELD',
      },
    },
    rules: {
      title: 'Skyjojo Rules & Helper',
      goalHeading: 'Objective',
      goalText: (target) =>
        `Finish with the lowest total score when any player reaches ${target} points. Each player starts with 12 face-down cards (4×3) and flips 2 to begin.`,
      step1Title: '1. Draw from Deck',
      step1Desc: 'Either swap it with any card in your grid, OR discard it and flip one face-down card.',
      step2Title: '2. Take from Discard',
      step2Desc: 'Must replace one card in your grid (you cannot discard it back).',
      step3Title: '3. Column Clear (0 pts!)',
      step3Desc: '3 identical face-up cards in a vertical column immediately clear for 0 points!',
      step3RowBonus: 'Row Clear is ON: 4 identical face-up cards in a row also clear!',
      step4Title: '4. Round End & 2× Risk',
      step4Desc: 'When a player reveals their last card, everyone else gets 1 final turn.',
      step4Double:
        'Double-Penalty: If the player who went out does NOT have the strictly lowest round score, their positive score is doubled!',
      step4NoDouble: 'Relaxed Ending is ON: Double-Penalty is disabled.',
      colorsHeading: 'Card Value Colors',
      colorIndigo: '-2 / -1 (Best!)',
      colorCyan: '0 (Zero)',
      colorEmerald: '1 – 4 (Low)',
      colorAmber: '5 – 8 (Medium)',
      colorCrimson: '9 – 12 (High!)',
      specialHeading: 'Skyjojo+ Special Action Cards',
      wildTitle: 'Wildcard (0 pts)',
      wildDesc: 'Matches any number in a column (or row) to complete a clear!',
      swapTitle: 'Swap (2 pts)',
      swapDesc: 'Trade one of your grid cards with any unfrozen opponent card.',
      peekTitle: 'Peek (1 pt)',
      peekDesc: 'Secretly inspect up to 2 of your own face-down cards.',
      freezeTitle: 'Freeze Shield (0 pts)',
      freezeDesc: 'Lock one column against Swaps & block Double-Penalty if kept!',
      proTipsHeading: 'Quick Strategy Tips',
      proTip1: 'Aim for Column Clears on high numbers (8–12) to erase 30+ points in one move.',
      proTip2: 'Avoid going out first unless you are confident you have the strictly lowest score.',
      proTip3: 'On MacBook Air, use keyboard shortcuts: D (Draw), S (Discard pile), X (Discard drawn).',
    },
  },
  fr: {
    appSubtitle: 'Table de Cartes P2P Privée',
    securityBadge: '100 % Gratuit · Zéro API · P2P Chiffré + Validation Hôte',
    tabs: {
      create: 'Créer Salon',
      join: 'Rejoindre',
      local: 'Même Écran',
    },
    home: {
      displayName: 'Votre Pseudo',
      hostPlaceholder: 'ex. Alex',
      guestPlaceholder: 'ex. Sam',
      hostDesc:
        'Crée un salon privé chiffré avec lien et QR Code. Chaque joueur attend votre clic Accepter avant d’entrer à la table.',
      createRoomBtn: 'Créer un Salon Privé',
      roomCode: 'Code Salon',
      passphrase: 'Mot de passe',
      joinRoomBtn: 'Demander à Rejoindre',
      playersCount: 'Joueurs',
      specialCardsToggle: 'Cartes Action Spéciales Skyjojo+',
      startLocalBtn: 'Lancer en Local',
      openRulesBtn: 'Règles & Aide de jeu',
      invalidName: 'Entrez un pseudo valide.',
      invalidCode: 'Le code doit contenir 4 à 12 lettres/chiffres.',
      invalidPassphrase: 'Le mot de passe doit contenir au moins 4 caractères.',
      resumeTitle: 'Reprendre la partie sauvegardée',
      resumeBtn: 'Reprendre',
      deleteSaveBtn: 'Effacer',
      savedOnlineTag: 'Salon En Ligne',
      savedLocalTag: 'Même Écran',
    },
    install: {
      title: 'Installer l’app Skyjojo',
      oneClickDesc: 'Ajoutez Skyjojo en 1 clic pour jouer en plein écran.',
      iosSteps: 'Touchez Partager (□↑) dans Safari puis « Sur l’écran d’accueil ».',
      installBtn: 'Installer',
    },
    connecting: {
      approvalTitle: 'Validation de l’hôte requise',
      deniedTitle: 'Accès refusé',
      connectingTitle: 'Connexion sécurisée...',
      defaultMsg: 'Établissement de la connexion WebRTC chiffrée...',
      backHome: 'Retour à l’accueil',
    },
    lobby: {
      encryptedInvite: 'Invitation Chiffrée',
      locked: 'Verrouillé',
      open: 'Ouvert',
      copyInvite: 'Copier',
      copied: 'Copié !',
      shareInvite: 'Partager',
      showQr: 'Afficher QR',
      hideQr: 'Masquer QR',
      scanQrHint: 'Scannez avec l’appareil photo iPhone / iPad',
      waitingRoom: 'Salle d’attente — Valider l’entrée',
      roster: 'Joueurs à table',
      hostBadge: 'Hôte',
      rulesHeader: 'Règles & Options Skyjojo+',
      specialCardsLabel: 'Cartes Action Spéciales',
      specialCardsDesc: 'Joker ★, Échange ⇄, Coup d’œil 👁, Bouclier 🛡',
      rowClearLabel: 'Bonus Ligne Complète',
      rowClearDesc: '4 cartes identiques sur une ligne s’annulent aussi !',
      noDoubleLabel: 'Fin Détente (Sans pénalité ×2)',
      noDoubleDesc: 'Désactive le doublement si le finisseur n’a pas le plus petit score',
      targetScore: 'Score Cible',
      turnTimer: 'Chrono Tour',
      off: 'Off',
      waitingFriend: 'En attente d’au moins 1 ami...',
      dealRound1: 'Lancer Manche 1',
      waitingHostStart: 'En attente que l’hôte lance la partie...',
    },
    game: {
      roundShort: 'Manche ',
      pts: 'pts',
      table: 'Table',
      total: 'Total',
      deck: 'Pioche',
      discard: 'Défausse',
      holding: 'En main',
      clearedShort: 'VIDE',
      shieldBadge: 'Bouclier',
      colPrefix: 'Col',
      close: 'Fermer',
      discardAndFlip: 'Défausser & Retourner',
      donePeeking: 'Terminer',
      skipAction: 'Passer l’action',
      helperOn: 'Aide On',
      helperOff: 'Aide Off',
      passDeviceTo: 'Passez l’appareil à',
      showMyCards: 'Afficher mes cartes',
      gameOver: 'Partie terminée !',
      roundComplete: 'Manche terminée',
      doublePenaltyBadge: 'PÉNALITÉ ×2',
      shieldedBadge: 'PROTÉGÉ',
      dealNextRound: 'Manche suivante',
      exit: 'Quitter',
      swapOpponentTitle: 'Touchez une carte à échanger chez',
      opponentBoardTitle: 'Grille de',
      zoomHint: 'Zoom',
      allBoards: 'Toutes',
      singleZoom: 'Focus',
      playingNow: 'En cours',
      yourTurnBadge: 'À VOUS',
      youBadge: 'VOUS',
      chatTitle: 'Chat & Réactions',
      chatPlaceholder: 'Écrire un message...',
      chatEmpty: 'Envoyez une réaction rapide ou un message !',
      chatSend: 'Envoyer',
      reactions: {
        fire: '🔥 Joli coup !',
        devil: '😈 Attention !',
        cry: '😭 Non !',
        gg: '🎉 Bien joué !',
        ice: '🥶 Gelé !',
        bolt: '⚡ À toi !',
      },
      prompts: {
        flipInitial: (rem, round) =>
          `Retournez ${rem} carte${rem > 1 ? 's' : ''} cachée${rem > 1 ? 's' : ''} (Manche ${round})`,
        waitingOthersFlip: 'En attente des autres joueurs...',
        opponentTurn: (name) => `Tour de ${name}`,
        drawStep: 'À vous ! Piochez ou prenez la Défausse.',
        decideDeck: 'Remplacez une carte de votre grille ou Défaussez.',
        decideDiscard: 'Touchez une carte de votre grille à remplacer.',
        flipAfterDiscard: 'Retournez une carte face cachée.',
        swapOwn: 'ÉCHANGE (1/2) : Touchez une de VOS cartes à échanger.',
        swapTarget: 'ÉCHANGE (2/2) : Touchez une carte adverse à échanger.',
        peekChoose: (rem) => `COUP D’ŒIL (${rem} rest.) : Touchez une carte cachée, ou Terminer.`,
        peekDone: 'COUP D’ŒIL fini — touchez Terminer.',
        freezeChoose: 'BOUCLIER : Touchez une carte ou un en-tête de colonne pour la verrouiller.',
      },
      helperTips: {
        initialFlip: 'Astuce : Retournez 2 cartes — la somme la plus élevée commence.',
        drawLowDiscard: (val) =>
          `Astuce : Super ${val} en défausse ! Prenez-le pour remplacer une grosse carte.`,
        drawGeneral: 'Astuce : Piochez sauf si la défausse améliore votre grille ou finit une colonne.',
        holdingLow: (val) =>
          `Astuce : Excellent ${val} ! Remplacez votre plus grosse carte visible ou cachée.`,
        holdingMid: (val) =>
          `Astuce : ${val} est correct — remplacez une carte haute (7–12) ou préparez une colonne.`,
        holdingHigh: (val) =>
          `Astuce : ${val} est élevé ! Préférez « Défausser & Retourner » sauf si cela vide une colonne.`,
        holdingAction:
          'Astuce : Posez cette Carte Spéciale dans votre grille pour activer son pouvoir !',
        flipAfterDiscard: 'Astuce : Retournez une carte dans une colonne que vous voulez compléter.',
        swapOwn: 'Astuce : Choisissez votre carte la plus haute (9–12) pour la donner à un adversaire !',
        swapTarget: 'Astuce : Sélectionnez un adversaire ci-dessus et volez sa plus petite carte !',
        peek: 'Astuce : Regardez secrètement jusqu’à 2 cartes cachées pour anticiper vos prochains tours.',
        freeze: 'Astuce : Protégez une colonne faible (garder ce Bouclier bloque aussi la pénalité ×2 !).',
        waiting: 'Astuce : Observez la défausse des adversaires pour deviner leurs colonnes.',
      },
      cardActions: {
        wildcard: 'JOKER',
        swap: 'ÉCHANGE',
        peek: 'ŒIL',
        freeze: 'BOUCLIER',
      },
    },
    rules: {
      title: 'Règles & Aide Skyjojo',
      goalHeading: 'Objectif',
      goalText: (target) =>
        `Obtenir le plus petit score total lorsqu’un joueur atteint ${target} points. Chaque joueur reçoit 12 cartes cachées (4×3) et en retourne 2 au départ.`,
      step1Title: '1. Piocher au paquet',
      step1Desc: 'Échangez-la avec une carte de votre grille, OU défaussez-la et retournez une carte cachée.',
      step2Title: '2. Prendre la Défausse',
      step2Desc: 'Vous devez obligatoirement remplacer une carte de votre grille.',
      step3Title: '3. Colonne annulée (0 pt !)',
      step3Desc: '3 cartes visibles identiques en colonne disparaissent aussitôt pour 0 point !',
      step3RowBonus: 'Bonus Ligne actif : 4 cartes identiques sur une ligne disparaissent aussi !',
      step4Title: '4. Fin de manche & Risque ×2',
      step4Desc: 'Dès qu’un joueur révèle sa dernière carte, chaque autre joueur joue 1 dernier tour.',
      step4Double:
        'Pénalité ×2 : Si le joueur qui finit en premier n’a PAS le score strictement le plus bas, ses points positifs sont doublés !',
      step4NoDouble: 'Mode Détente actif : la pénalité ×2 est désactivée.',
      colorsHeading: 'Couleurs des valeurs',
      colorIndigo: '-2 / -1 (Top !)',
      colorCyan: '0 (Zéro)',
      colorEmerald: '1 – 4 (Bas)',
      colorAmber: '5 – 8 (Moyen)',
      colorCrimson: '9 – 12 (Haut !)',
      specialHeading: 'Cartes Action Spéciales Skyjojo+',
      wildTitle: 'Joker ★ (0 pt)',
      wildDesc: 'S’adapte à n’importe quel chiffre pour compléter une colonne (ou ligne) !',
      swapTitle: 'Échange ⇄ (2 pts)',
      swapDesc: 'Échangez une de vos cartes avec une carte adverse non protégée.',
      peekTitle: 'Coup d’œil 👁 (1 pt)',
      peekDesc: 'Regardez secrètement jusqu’à 2 de vos cartes face cachée.',
      freezeTitle: 'Bouclier 🛡 (0 pt)',
      freezeDesc: 'Verrouille une colonne contre les Échanges et bloque la pénalité ×2 si conservé !',
      proTipsHeading: 'Conseils stratégiques',
      proTip1: 'Visez les colonnes de gros chiffres (8–12) pour effacer 30+ points d’un coup.',
      proTip2: 'Ne finissez pas la manche en premier sans être sûr d’avoir le score le plus bas.',
      proTip3: 'Sur MacBook Air, utilisez le clavier : D (Pioche), S (Défausse), X (Défausser).',
    },
  },
};
