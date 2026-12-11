/* Chess CS trap and finish data. Plain JS, shared by the interface, the Node verifier and the Android app.
   M(san, note, kids, end) is one move in a trap tree. Whose move it is follows from the position, so nodes store
   no side. At my moves there is exactly one kid. At the opponent's moves the first kid is the bait and the rest
   are deviations. end marks a leaf:
     'mate'     checkmate on the board
     'win'      clearly winning for me (about +2.5 or more)
     'edge'     a lasting advantage (about +0.4 or more)
     'avoided'  the opponent dodged it and I am not worse
     'playable' the opponent dodged it and I am a little worse but fine
   tests/web/verify.js checks every line for legality and tests/web/sfcheck.js checks each end with Stockfish. */
(function (root) {
  function M(san, note, kids, end) {
    var n = { san: san, note: note || '' };
    if (kids && kids.length) n.kids = kids;
    if (end) n.end = end;
    return n;
  }

  var TRAPS = [
    {
      id: 'fools-mate', name: "Fool's Mate", side: 'b', level: 1, family: 'Bird-style blunders', theme: 'Mate in 2',
      idea: 'If White pushes the f and g pawns early, the queen reaches h4 with mate.',
      lines: [
        M('f3', 'White weakens the diagonal that leads to its own king.', [
          M('e5', 'Open the diagonal for the queen and take the centre.', [
            M('g4', 'The second weakening move.', [
              M('Qh4#', 'Checkmate. The king has no squares and nothing can block on f2.', null, 'mate')
            ]),
            M('e4', 'White repairs the diagonal in time.', null, 'avoided'),
            M('Nc3', 'Normal development, so the trap is off.', null, 'avoided')
          ])
        ]),
        M('e4', 'A normal opening move. Nothing to spring here, so play ...e5 and develop.', null, 'avoided')
      ]
    },
    {
      id: 'scholars-mate', name: "Scholar's Mate", side: 'w', level: 1, family: 'Open Game', theme: 'Mate in 4',
      idea: 'Bishop and queen both aim at f7. If Black ignores it, Qxf7 is mate.',
      lines: [
        M('e4', 'Take the centre and open lines for the queen and bishop.', [
          M('e5', '', [
            M('Bc4', 'The bishop eyes f7, the weakest square next to the black king.', [
              M('Nc6', '', [
                M('Qh5', 'The queen joins the bishop against f7 and also hits e5.', [
                  M('Nf6', 'Black attacks the queen and forgets about f7.', [
                    M('Qxf7#', 'Checkmate. The bishop guards the queen and the king has no flight square.', null, 'mate')
                  ]),
                  M('g6', 'Black attacks the queen and blocks the diagonal.', [
                    M('Qf3', 'Keep the pressure on f7 and keep the queen safe.', [
                      M('Nf6', 'Black defends f7. Now develop with Nc3 and d3 and stop chasing with the queen.', null, 'avoided')
                    ])
                  ]),
                  M('Qe7', 'Black guards f7 with the queen. The trap is off, so develop with Nc3.', null, 'avoided')
                ])
              ])
            ])
          ])
        ])
      ]
    },
    {
      id: 'legal-mate', name: "Légal's Mate", side: 'w', level: 2, family: 'Italian Game', theme: 'Queen sacrifice',
      idea: 'Give up the queen to a pinning bishop, then mate with three minor pieces.',
      lines: [
        M('e4', '', [
          M('e5', '', [
            M('Nf3', 'Develop and attack e5.', [
              M('d6', 'A solid-looking reply.', [
                M('Bc4', 'Aim at f7 again.', [
                  M('Bg4', 'Black pins the knight and ignores what is hanging on e5.', [
                    M('Nc3', 'Develop. The knight on f3 is pinned, but that is part of the plan.', [
                      M('g6', 'Black tries to stop Qh5 and walks into the trap.', [
                        M('Nxe5', 'The bait. White lets Black take the queen.', [
                          M('Bxd1', 'Black takes the queen.', [
                            M('Bxf7+', 'Check. The knight on e5 covers d7, so the king is forced forward.', [
                              M('Ke7', 'Forced.', [
                                M('Nd5#', 'Checkmate with bishop, knight and knight.', null, 'mate')
                              ])
                            ])
                          ]),
                          M('dxe5', 'Black takes the knight instead.', [
                            M('Qxg4', 'The pinned bishop falls. White is a pawn up and better.', null, 'edge')
                          ])
                        ])
                      ]),
                      M('Nf6', 'Black develops and the trap is off. Castle and keep the bishop on c4.', null, 'avoided')
                    ])
                  ])
                ])
              ])
            ])
          ])
        ])
      ]
    },
    {
      id: 'caro-smothered', name: 'Caro-Kann Smothered Mate', side: 'w', level: 2, family: 'Caro-Kann Defence', theme: 'Smothered mate',
      idea: 'Black develops the wrong knight and the king is mated by a knight on d6.',
      lines: [
        M('e4', 'Take the centre.', [
          M('c6', 'The Caro-Kann.', [
            M('d4', 'Build a big centre.', [
              M('d5', '', [
                M('Nc3', 'Defend e4 and add pressure on d5.', [
                  M('dxe4', 'Black takes the pawn.', [
                    M('Nxe4', 'Recapture. The knight now eyes d6 and f6.', [
                      M('Nd7', 'A natural developing move that sets the trap.', [
                        M('Qe2', 'The queen looks at the e-file. The knight on d7 now blocks its own king.', [
                          M('Ngf6', 'Black attacks the knight on e4 and forgets the king.', [
                            M('Nd6#', 'Double check from the knight and the queen. The king is smothered by its own pieces.', null, 'mate')
                          ]),
                          M('e6', 'Black opens a flight square. The trap is off, so develop with Nf3.', [
                            M('Nf3', 'Normal development with a comfortable game.', null, 'avoided')
                          ])
                        ])
                      ]),
                      M('Bf5', 'The best reply, hitting the knight. No trap here.', [
                        M('Ng3', 'Retreat and keep the bishop pair in mind.', [
                          M('Bg6', 'A level position. Play h4 and Nf3 next.', null, 'avoided')
                        ])
                      ])
                    ])
                  ])
                ])
              ])
            ])
          ])
        ])
      ]
    },
    {
      id: 'fried-liver', name: 'Fried Liver Attack', side: 'w', level: 2, family: 'Italian Game', theme: 'Attack',
      idea: 'Sacrifice a knight on f7 and chase the king into the open.',
      lines: [
        M('e4', '', [
          M('e5', '', [
            M('Nf3', '', [
              M('Nc6', '', [
                M('Bc4', 'Aim at f7.', [
                  M('Nf6', 'The Two Knights Defence.', [
                    M('Ng5', 'A second attacker on f7.', [
                      M('d5', 'The natural reply, and the start of the trap.', [
                        M('exd5', 'Open the e-file and keep hitting f7.', [
                          M('Nxd5', 'Black takes back. This is the mistake that allows the attack.', [
                            M('Nxf7', 'The Fried Liver. The knight takes with a fork on the queen and rook.', [
                              M('Kxf7', 'The king has to take.', [
                                M('Qf3+', 'Check, and it also hits d5.', [
                                  M('Ke6', 'The king is dragged into the centre.', [
                                    M('Nc3', 'Add another attacker. White has a strong attack for the piece.', null, 'edge')
                                  ])
                                ])
                              ])
                            ])
                          ]),
                          M('Na5', 'The correct reply. Black will drive the bishop away.', [
                            M('Bb5+', 'Check, forcing a decision.', [
                              M('c6', '', [
                                M('dxc6', '', [
                                  M('bxc6', '', [
                                    M('Be2', 'Keep the bishop.', [
                                      M('h6', 'Black kicks the knight.', [
                                        M('Nf3', 'Retreat. Black is a little better but it is a long game.', [
                                          M('e4', 'Black gains space.', null, 'playable')
                                        ])
                                      ])
                                    ])
                                  ])
                                ])
                              ])
                            ])
                          ])
                        ])
                      ])
                    ])
                  ])
                ])
              ])
            ])
          ])
        ])
      ]
    },
    {
      id: 'blackburne-shilling', name: 'Blackburne Shilling', side: 'b', level: 2, family: 'Italian Game', theme: 'Mate in 8',
      idea: 'Offer the e5 pawn. If White grabs it, the black queen and knight mate on f3.',
      lines: [
        M('e4', '', [
          M('e5', '', [
            M('Nf3', '', [
              M('Nc6', '', [
                M('Bc4', '', [
                  M('Nd4', 'Looks careless. It invites White to take e5.', [
                    M('Nxe5', 'White takes the pawn.', [
                      M('Qg5', 'A double attack on the knight on e5 and the pawn on g2.', [
                        M('Nxf7', 'White grabs a second pawn and attacks the queen and rook.', [
                          M('Qxg2', 'The queen takes and attacks the rook on h1.', [
                            M('Rf1', 'White saves the rook.', [
                              M('Qxe4+', 'Check on the open file.', [
                                M('Be2', 'The only way to block.', [
                                  M('Nf3#', 'Checkmate. The knight is protected by the queen and the king is boxed in.', null, 'mate')
                                ])
                              ])
                            ])
                          ])
                        ])
                      ])
                    ]),
                    M('Nxd4', 'White takes the knight.', [
                      M('exd4', 'Black recaptures. White is a little better here, but it is a normal game. Play ...d6 and ...Nf6 and keep developing.', null, 'playable')
                    ])
                  ])
                ])
              ])
            ])
          ])
        ])
      ]
    },
    {
      id: 'elephant-trap', name: 'Elephant Trap', side: 'b', level: 2, family: "Queen's Gambit Declined", theme: 'Wins a piece',
      idea: 'Let White take the d5 pawn. The knight is pinned by a tactic and falls.',
      lines: [
        M('d4', '', [
          M('d5', '', [
            M('c4', '', [
              M('e6', '', [
                M('Nc3', '', [
                  M('Nf6', '', [
                    M('Bg5', 'White pins the knight on f6.', [
                      M('Nbd7', 'A quiet move that sets the trap.', [
                        M('cxd5', 'White opens the c-file.', [
                          M('exd5', 'Black recaptures and leaves d5 attacked twice.', [
                            M('Nxd5', 'The bait. White wins a pawn and sees a queen trade coming.', [
                              M('Nxd5', 'Black takes the knight.', [
                                M('Bxd8', 'White takes the queen.', [
                                  M('Bb4+', 'The key move. Check, and the white queen has to block.', [
                                    M('Qd2', 'Forced.', [
                                      M('Bxd2+', 'Black takes the queen.', [
                                        M('Kxd2', 'White recaptures.', [
                                          M('Kxd8', 'Black takes the last bishop and is a knight for a pawn up.', null, 'win')
                                        ])
                                      ])
                                    ])
                                  ])
                                ])
                              ])
                            ]),
                            M('e3', 'White keeps the structure. Play ...Be7 and castle.', null, 'avoided')
                          ])
                        ]),
                        M('e3', 'White keeps it quiet. Play ...Be7 and castle.', null, 'avoided')
                      ])
                    ])
                  ])
                ])
              ])
            ])
          ])
        ])
      ]
    },
    {
      id: 'budapest-mate', name: 'Budapest Gambit Mate', side: 'b', level: 2, family: 'Budapest Gambit', theme: 'Knight mate',
      idea: 'Win the pawn back and mate with a knight on d3 if White captures on b4.',
      lines: [
        M('d4', '', [
          M('Nf6', '', [
            M('c4', '', [
              M('e5', 'The Budapest Gambit.', [
                M('dxe5', 'White takes the pawn.', [
                  M('Ng4', 'Attack e5 right away.', [
                    M('Bf4', 'White defends the pawn.', [
                      M('Nc6', 'A second attacker on e5.', [
                        M('Nf3', '', [
                          M('Bb4+', 'Check. The bishop will be offered on b4.', [
                            M('Nbd2', 'White blocks, and now the e5 pawn is attacked twice.', [
                              M('Qe7', 'Pile up on e5 and prepare the finish.', [
                                M('a3', 'White attacks the bishop. This is the mistake.', [
                                  M('Ngxe5', 'Ignore the bishop. The knight on e5 covers d3.', [
                                    M('axb4', 'White wins a piece and falls into the net.', [
                                      M('Nd3#', 'Checkmate. The king on e1 has no squares and the bishop on f4 cannot help.', null, 'mate')
                                    ]),
                                    M('Nxe5', 'White takes first, which is the safer way.', [
                                      M('Nxe5', 'Black recaptures with a good game.', null, 'avoided')
                                    ])
                                  ])
                                ]),
                                M('e3', 'The careful move. The trap is off.', [
                                  M('Ngxe5', 'Take the pawn back.', [
                                    M('Nxe5', '', [
                                      M('Nxe5', 'Black has regained the pawn and has an easy game.', null, 'avoided')
                                    ])
                                  ])
                                ])
                              ])
                            ])
                          ])
                        ])
                      ])
                    ])
                  ])
                ])
              ])
            ])
          ])
        ])
      ]
    },
    {
      id: 'englund-trap', name: 'Englund Gambit Trap', side: 'b', level: 3, family: 'Englund Gambit', theme: 'Queen raid',
      idea: 'Sacrifice a pawn, raid with the queen, and either mate on c1 or win a rook.',
      lines: [
        M('d4', '', [
          M('e5', 'The Englund Gambit.', [
            M('dxe5', 'White takes the pawn.', [
              M('Nc6', 'Attack e5.', [
                M('Nf3', '', [
                  M('Qe7', 'The queen guards the knight and eyes b4.', [
                    M('Bf4', 'White defends e5 once more.', [
                      M('Qb4+', 'Check, and the queen eyes b2.', [
                        M('Bd2', 'White offers the queen trade.', [
                          M('Qxb2', 'Take the pawn. The queen now attacks the rook on a1.', [
                            M('Bc3', 'White attacks the queen.', [
                              M('Bb4', 'Counter. The bishop attacks the bishop on c3 and the pin on d2 is coming.', [
                                M('Qd2', 'White offers a queen trade.', [
                                  M('Bxc3', 'Take the bishop. Now White has two ways to recapture.', [
                                    M('Qxc3', 'The queen takes. This loses at once.', [
                                      M('Qc1#', 'Checkmate. The queen on c1 has no answer and the king has no squares.', null, 'mate')
                                    ]),
                                    M('Nxc3', 'The knight takes. Now the rook falls.', [
                                      M('Qxa1+', 'Black wins a rook with check.', null, 'win')
                                    ])
                                  ])
                                ])
                              ])
                            ])
                          ])
                        ])
                      ])
                    ])
                  ])
                ])
              ])
            ]),
            M('e3', 'White declines the pawn.', [
              M('exd4', 'Take the pawn back.', [
                M('exd4', 'A normal position. Play ...d5 and develop.', null, 'avoided')
              ])
            ])
          ])
        ])
      ]
    },
    {
      id: 'lasker-trap', name: 'Lasker Trap', side: 'b', level: 3, family: 'Albin Countergambit', theme: 'Underpromotion',
      idea: 'Let White take the bishop, then check, check and promote to a knight.',
      lines: [
        M('d4', '', [
          M('d5', '', [
            M('c4', '', [
              M('e5', 'The Albin Countergambit.', [
                M('dxe5', 'White takes the pawn.', [
                  M('d4', 'Push the pawn and gain space.', [
                    M('e3', 'White attacks the pawn.', [
                      M('Bb4+', 'Check.', [
                        M('Bd2', 'White blocks.', [
                          M('dxe3', 'Take the pawn and open the f2 square. The bishop on b4 is offered.', [
                            M('Bxb4', 'White takes the bishop. This is the mistake.', [
                              M('exf2+', 'Check. The pawn threatens to promote.', [
                                M('Ke2', 'The king steps up.', [
                                  M('fxg1=N+', 'Promote to a knight. A queen would be taken by the rook.', [
                                    M('Rxg1', '', [
                                      M('Bg4+', 'Check and winning. Black will take the queen next.', null, 'win')
                                    ])
                                  ])
                                ]),
                                M('Kxf2', 'The king takes. The white queen is hanging on d1.', [
                                  M('Qxd1', 'Black wins the queen.', null, 'win')
                                ])
                              ])
                            ]),
                            M('fxe3', 'White takes the pawn and avoids the trap.', [
                              M('Bxd2+', 'Trade the bishops with check.', [
                                M('Qxd2', 'A level position.', null, 'avoided')
                              ])
                            ])
                          ])
                        ])
                      ])
                    ])
                  ])
                ])
              ])
            ])
          ])
        ])
      ]
    },
    {
      id: 'noahs-ark', name: "Noah's Ark Trap", side: 'b', level: 3, family: 'Ruy Lopez', theme: 'Traps the bishop',
      idea: 'Three pawns on the queenside lock in the white bishop on b3.',
      lines: [
        M('e4', '', [
          M('e5', '', [
            M('Nf3', '', [
              M('Nc6', '', [
                M('Bb5', 'The Ruy Lopez.', [
                  M('a6', 'Ask the bishop a question.', [
                    M('Ba4', '', [
                      M('d6', 'A solid move that prepares the trap.', [
                        M('d4', 'White grabs the centre.', [
                          M('b5', 'Kick the bishop.', [
                            M('Bb3', 'The bishop retreats to its future cage.', [
                              M('Nxd4', 'Trade off the centre.', [
                                M('Nxd4', '', [
                                  M('exd4', '', [
                                    M('Qxd4', 'White wins a pawn. This is the bait.', [
                                      M('c5', 'Attack the queen. The bishop on b3 now has no good squares.', [
                                        M('Qd5', 'The queen goes after the b-pawn.', [
                                          M('Be6', 'Attack the queen again.', [
                                            M('Qc6+', 'Check.', [
                                              M('Bd7', 'Block with tempo.', [
                                                M('Qd5', 'The queen goes back.', [
                                                  M('c4', 'The bishop on b3 is trapped. Black wins a piece.', null, 'win')
                                                ])
                                              ])
                                            ])
                                          ])
                                        ])
                                      ])
                                    ])
                                  ])
                                ])
                              ])
                            ])
                          ])
                        ])
                      ])
                    ])
                  ])
                ])
              ])
            ])
          ])
        ])
      ]
    }
  ];

  /* Short mates to practise. solution lists my move, then the forced reply, then my move. */
  var FINISHES = [
    { id: 'back-rank', name: 'Back-rank mate', fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', solution: ['Rd8#'],
      idea: 'The king is boxed in by its own pawns. One rook check on the back rank ends it.' },
    { id: 'queen-f7', name: 'Queen and bishop on f7', fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4', solution: ['Qxf7#'],
      idea: 'The bishop on c4 guards f7, so the queen can take it with mate.' },
    { id: 'smothered', name: 'Smothered mate', fen: '6rk/6pp/8/6N1/8/8/8/6K1 w - - 0 1', solution: ['Nf7#'],
      idea: 'The king is blocked in by its own rook and pawns. A knight check cannot be stopped.' },
    { id: 'ladder', name: 'Two-rook ladder', fen: '7k/8/8/8/8/8/R7/1R4K1 w - - 0 1', solution: ['Rb7', 'Kg8', 'Ra8#'],
      idea: 'One rook cuts off the 7th rank. The other delivers mate on the 8th.' },
    { id: 'anastasia', name: "Anastasia's mate", fen: '5r2/4N1pk/8/8/8/8/2K5/R7 w - - 0 1', solution: ['Rh1#'],
      idea: 'A knight on e7 takes away g8 and g6 while a rook checks along the h-file.' },
    { id: 'arabian', name: 'Arabian mate', fen: '7k/8/5N2/8/8/8/7R/6K1 w - - 0 1', solution: ['Rh7#'],
      idea: 'The rook mates on the 7th and the knight on f6 protects it and covers g8.' },
    { id: 'epaulette', name: 'Epaulette mate', fen: '3rkr2/8/8/8/8/8/Q7/4K3 w - - 0 1', solution: ['Qe6#'],
      idea: 'The king is stuck between its own two rooks like shoulders under epaulettes.' },
    { id: 'philidor', name: "Philidor's legacy", fen: 'r5rk/6pp/7N/8/8/1Q6/8/6K1 w - - 0 1', solution: ['Qxg8+', 'Rxg8', 'Nf7#'],
      idea: 'Sacrifice the queen on g8 so the rook blocks its own king, then mate with the knight.' },
    { id: 'kq', name: 'King and queen', fen: '7k/8/5K2/8/8/8/8/6Q1 w - - 0 1', solution: ['Qg7#'],
      idea: 'The queen mates on g7 with the king guarding it. Never place the queen where the king can take it.' }
  ];

  var data = { TRAPS: TRAPS, FINISHES: FINISHES };
  if (typeof module !== 'undefined' && module.exports) module.exports = data;
  else root.CSDATA = data;
})(typeof window !== 'undefined' ? window : this);
