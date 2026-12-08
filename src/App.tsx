/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from "react";
import { 
  BookOpen, 
  RotateCcw, 
  Eye, 
  EyeOff, 
  Printer, 
  CheckCircle2, 
  AlertTriangle, 
  Grid as GridIcon,
  Play,
  Download,
  Upload,
  PlusCircle,
  CheckCheck
} from "lucide-react";

interface CrosswordWord {
  word: string;
  definition: string;
  direction?: "H" | "V";
  row?: number;
  col?: number;
  number?: number;
}

interface GridCell {
  letter: string;
  number?: number;
  wordIds: string[];
}

const EXAMPLE_WORDS = [
  "GATTO - Felino domestico che ama le fusa",
  "TAVOLO - Mobile con piano d'appoggio e gambe",
  "COMPUTER - Dispositivo elettronico programmabile",
  "SCUOLA - Luogo di educazione e istruzione",
  "MONTAGNA - Rilievo geografico di grande altezza",
  "MARE - Grande estensione di acqua salata",
  "LIBRO - Insieme di pagine stampate rilegate",
  "MUSICA - Arte dei suoni e delle melodie",
  "PIZZA - Celebre specialità gastronomica italiana",
  "CAFFE - Bevanda scura ed energizzante",
  "TRENO - Mezzo di trasporto su rotaie",
  "STELLA - Corpo celeste che brilla di luce propria",
  "SOLE - Stella attorno a cui orbita la Terra",
  "PENNA - Strumento per scrivere con inchiostro",
  "FIORE - Parte colorata e profumata della pianta"
];

const MAX_GRID = 18;

function shuffleWord(str: string): string {
  const arr = str.split("");
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  if (arr.join("") === str && str.length > 1) {
    const temp = arr[0];
    arr[0] = arr[1];
    arr[1] = temp;
  }
  return arr.join(" ");
}

export default function App() {
  const [inputText, setInputText] = useState(EXAMPLE_WORDS.join("\n"));
  
  const [placedWords, setPlacedWords] = useState<CrosswordWord[]>([]);
  const [discardedWords, setDiscardedWords] = useState<string[]>([]);
  const [solutionGrid, setSolutionGrid] = useState<Array<Array<GridCell | null>>>([]);
  
  const [gridBounds, setGridBounds] = useState({ minR: 0, maxR: MAX_GRID - 1, minC: 0, maxC: MAX_GRID - 1 });
  
  const [userGrid, setUserGrid] = useState<Array<Array<string>>>([]);
  const [showSolutions, setShowSolutions] = useState(false);
  const [verificationStatus, setVerificationStatus] = useState<Record<string, boolean>>({}); // "r,c" -> isCorrect
  const [correctWordsMap, setCorrectWordsMap] = useState<Record<string, boolean>>({}); // word key -> isCorrect
  
  const [selectedWord, setSelectedWord] = useState<CrosswordWord | null>(null);
  const [selectedDirection, setSelectedDirection] = useState<"H" | "V">("H");
  const [selectedCell, setSelectedCell] = useState<{ row: number; col: number } | null>(null);

  const [activeTab, setActiveTab] = useState<"setup" | "play">("setup");
  const [errorMsg, setErrorMsg] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const inputRefs = useRef<Map<string, HTMLInputElement>>(new Map());

  // Auto-focus input when selectedCell changes
  useEffect(() => {
    if (selectedCell && !showSolutions) {
      const key = `${selectedCell.row},${selectedCell.col}`;
      inputRefs.current.get(key)?.focus();
    }
  }, [selectedCell, showSolutions]);

  const handleSaveSchema = () => {
    if (placedWords.length === 0) {
      alert("Nessun cruciverba generato da salvare.");
      return;
    }
    const data = {
      version: 1,
      timestamp: new Date().toISOString(),
      inputText,
      placedWords,
      discardedWords,
      solutionGrid,
      userGrid,
      gridBounds
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "cruciverba.json";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleFileLoad = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const json = JSON.parse(event.target?.result as string);
        if (!json || !Array.isArray(json.placedWords) || !Array.isArray(json.solutionGrid)) {
          throw new Error("Formato file non valido.");
        }
        setPlacedWords(json.placedWords);
        setDiscardedWords(json.discardedWords || []);
        setSolutionGrid(json.solutionGrid);
        setUserGrid(json.userGrid || []);
        setGridBounds(json.gridBounds || { minR: 0, maxR: MAX_GRID - 1, minC: 0, maxC: MAX_GRID - 1 });
        if (json.inputText) setInputText(json.inputText);
        
        setActiveTab("play");
        if (json.placedWords.length > 0) {
          setSelectedWord(json.placedWords[0]);
          setSelectedDirection(json.placedWords[0].direction || "H");
          setSelectedCell({ row: json.placedWords[0].row!, col: json.placedWords[0].col! });
        }
        setVerificationStatus({});
        setCorrectWordsMap({});
        setShowSolutions(false);
      } catch (err: any) {
        console.error(err);
        alert("Errore nel caricamento del file JSON. Assicurati che sia un file di cruciverba valido.");
      } finally {
        if (fileInputRef.current) {
          fileInputRef.current.value = "";
        }
      }
    };
    reader.onerror = () => {
      alert("Errore durante la lettura del file.");
    };
    reader.readAsText(file);
  };

  const parseInput = () => {
    const lines = inputText.split("\n");
    const parsed: { word: string; definition: string }[] = [];
    
    for (let line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      
      let word = "";
      let definition = "";
      
      if (trimmed.includes("-")) {
        const parts = trimmed.split("-");
        word = parts[0].trim().toUpperCase().replace(/[^A-Z]/g, "");
        definition = parts.slice(1).join("-").trim();
      } else {
        word = trimmed.toUpperCase().replace(/[^A-Z]/g, "");
      }
      
      if (word.length >= 2) {
        if (!definition) {
          definition = `Anagramma (${word.length} lettere): ${shuffleWord(word)}`;
        }
        parsed.push({ word, definition });
      }
    }
    return parsed;
  };

  const handleGenerate = () => {
    const rawWords = parseInput();
    if (rawWords.length === 0) {
      setErrorMsg("Inserisci almeno una parola valida (formato: PAROLA - Definizione).");
      return;
    }
    setErrorMsg("");

    const sorted = [...rawWords].sort((a, b) => b.word.length - a.word.length);

    let g: Array<Array<GridCell | null>> = Array(MAX_GRID).fill(null).map(() => Array(MAX_GRID).fill(null));
    let placed: CrosswordWord[] = [];
    let discarded: string[] = [];

    const first = sorted[0];
    const startR = Math.floor(MAX_GRID / 2);
    const startC = Math.floor((MAX_GRID - first.word.length) / 2);

    for (let i = 0; i < first.word.length; i++) {
      g[startR][startC + i] = {
        letter: first.word[i],
        wordIds: [first.word]
      };
    }
    placed.push({
      ...first,
      direction: "H",
      row: startR,
      col: startC
    });

    for (let i = 1; i < sorted.length; i++) {
      const item = sorted[i];
      const w = item.word;
      let bestPlacement: { row: number; col: number; direction: "H" | "V"; score: number } | null = null;

      for (let r = 0; r < MAX_GRID; r++) {
        for (let c = 0; c < MAX_GRID; c++) {
          if (g[r][c] !== null) {
            const cellLetter = g[r][c]?.letter;
            for (let k = 0; k < w.length; k++) {
              if (w[k] === cellLetter) {
                const vRow = r - k;
                const vCol = c;
                if (canPlace(w, vRow, vCol, "V", g)) {
                  const score = scorePlacement(w, vRow, vCol, "V", g);
                  if (!bestPlacement || score > bestPlacement.score) {
                    bestPlacement = { row: vRow, col: vCol, direction: "V", score };
                  }
                }
                const hRow = r;
                const hCol = c - k;
                if (canPlace(w, hRow, hCol, "H", g)) {
                  const score = scorePlacement(w, hRow, hCol, "H", g);
                  if (!bestPlacement || score > bestPlacement.score) {
                    bestPlacement = { row: hRow, col: hCol, direction: "H", score };
                  }
                }
              }
            }
          }
        }
      }

      if (bestPlacement) {
        const { row, col, direction } = bestPlacement;
        for (let k = 0; k < w.length; k++) {
          const cr = direction === "V" ? row + k : row;
          const cc = direction === "H" ? col + k : col;
          if (!g[cr][cc]) {
            g[cr][cc] = { letter: w[k], wordIds: [w] };
          } else {
            g[cr][cc]!.wordIds.push(w);
          }
        }
        placed.push({ ...item, direction, row, col });
      } else {
        discarded.push(w);
      }
    }

    placed.sort((a, b) => {
      if ((a.row || 0) !== (b.row || 0)) return (a.row || 0) - (b.row || 0);
      if ((a.col || 0) !== (b.col || 0)) return (a.col || 0) - (b.col || 0);
      return a.direction === "H" ? -1 : 1;
    });

    let numCounter = 1;
    const cellNumbers = new Map<string, number>();
    const finalPlaced: CrosswordWord[] = [];

    placed.forEach(p => {
      const key = `${p.row},${p.col}`;
      let num = cellNumbers.get(key);
      if (!num) {
        num = numCounter++;
        cellNumbers.set(key, num);
      }
      finalPlaced.push({ ...p, number: num });
      if (g[p.row!][p.col!]) {
        g[p.row!][p.col!]!.number = num;
      }
    });

    let minR = MAX_GRID, maxR = 0, minC = MAX_GRID, maxC = 0;
    for (let r = 0; r < MAX_GRID; r++) {
      for (let c = 0; c < MAX_GRID; c++) {
        if (g[r][c] !== null) {
          minR = Math.min(minR, r);
          maxR = Math.max(maxR, r);
          minC = Math.min(minC, c);
          maxC = Math.max(maxC, c);
        }
      }
    }

    minR = Math.max(0, minR - 1);
    maxR = Math.min(MAX_GRID - 1, maxR + 1);
    minC = Math.max(0, minC - 1);
    maxC = Math.min(MAX_GRID - 1, maxC + 1);

    setGridBounds({ minR, maxR, minC, maxC });
    setSolutionGrid(g);
    setPlacedWords(finalPlaced);
    setDiscardedWords(discarded);

    const emptyUserGrid = Array(MAX_GRID).fill("").map(() => Array(MAX_GRID).fill(""));
    setUserGrid(emptyUserGrid);
    setShowSolutions(false);
    setVerificationStatus({});
    setCorrectWordsMap({});

    if (finalPlaced.length > 0) {
      setSelectedWord(finalPlaced[0]);
      setSelectedDirection(finalPlaced[0].direction || "H");
      setSelectedCell({ row: finalPlaced[0].row!, col: finalPlaced[0].col! });
    }

    setActiveTab("play");
  };

  function canPlace(word: string, row: number, col: number, direction: "H" | "V", g: Array<Array<GridCell | null>>) {
    const len = word.length;
    if (direction === "H") {
      if (col < 0 || col + len > MAX_GRID || row < 0 || row >= MAX_GRID) return false;
      if (col > 0 && g[row][col - 1] !== null) return false;
      if (col + len < MAX_GRID && g[row][col + len] !== null) return false;

      for (let k = 0; k < len; k++) {
        const r = row;
        const c = col + k;
        const cell = g[r][c];
        if (cell !== null) {
          if (cell.letter !== word[k]) return false;
        } else {
          if (r > 0 && g[r - 1][c] !== null) return false;
          if (r < MAX_GRID - 1 && g[r + 1][c] !== null) return false;
        }
      }
    } else {
      if (row < 0 || row + len > MAX_GRID || col < 0 || col >= MAX_GRID) return false;
      if (row > 0 && g[row - 1][col] !== null) return false;
      if (row + len < MAX_GRID && g[row + len][col] !== null) return false;

      for (let k = 0; k < len; k++) {
        const r = row + k;
        const c = col;
        const cell = g[r][c];
        if (cell !== null) {
          if (cell.letter !== word[k]) return false;
        } else {
          if (c > 0 && g[r][c - 1] !== null) return false;
          if (c < MAX_GRID - 1 && g[r][c + 1] !== null) return false;
        }
      }
    }
    return true;
  }

  function scorePlacement(word: string, row: number, col: number, direction: "H" | "V", g: Array<Array<GridCell | null>>) {
    let score = 0;
    const len = word.length;
    for (let k = 0; k < len; k++) {
      const r = direction === "V" ? row + k : row;
      const c = direction === "H" ? col + k : col;
      if (g[r][c] !== null) score++;
    }
    return score;
  }

  const handleClueClick = (item: CrosswordWord) => {
    if (showSolutions) return;
    setSelectedWord(item);
    setSelectedDirection(item.direction || "H");
    setSelectedCell({ row: item.row!, col: item.col! });
  };

  const handleCellClick = (r: number, c: number) => {
    if (!solutionGrid[r]?.[c] || showSolutions) return;

    const cellWords = placedWords.filter(pw => {
      const len = pw.word.length;
      if (pw.direction === "H") {
        return pw.row === r && c >= pw.col! && c < pw.col! + len;
      } else {
        return pw.col === c && r >= pw.row! && r < pw.row! + len;
      }
    });

    if (cellWords.length === 0) return;

    const isSameCell = selectedCell?.row === r && selectedCell?.col === c;

    if (cellWords.length === 1) {
      const pw = cellWords[0];
      setSelectedWord(pw);
      setSelectedDirection(pw.direction || "H");
      setSelectedCell({ row: r, col: c });
    } else {
      if (isSameCell) {
        const newDir = selectedDirection === "H" ? "V" : "H";
        const matchingWord = cellWords.find(w => w.direction === newDir) || cellWords[0];
        setSelectedWord(matchingWord);
        setSelectedDirection(matchingWord.direction || "H");
        setSelectedCell({ row: r, col: c });
      } else {
        const matchingWord = cellWords.find(w => w.direction === selectedDirection) || cellWords[0];
        setSelectedWord(matchingWord);
        setSelectedDirection(matchingWord.direction || "H");
        setSelectedCell({ row: r, col: c });
      }
    }
  };

  const advanceCursorWithinWord = (currR: number, currC: number) => {
    if (!selectedWord) return;
    const { row: wRow, col: wCol, direction, word } = selectedWord;
    const len = word.length;

    if (direction === "H") {
      const curIdx = currC - wCol!;
      const nextIdx = curIdx + 1;
      if (nextIdx < len) {
        setSelectedCell({ row: wRow!, col: wCol! + nextIdx });
      }
    } else {
      const curIdx = currR - wRow!;
      const nextIdx = curIdx + 1;
      if (nextIdx < len) {
        setSelectedCell({ row: wRow! + nextIdx, col: wCol! });
      }
    }
  };

  const getAdjacentCellInDirection = (row: number, col: number, dir: "H" | "V", step: number) => {
    const nextR = dir === "V" ? row + step : row;
    const nextC = dir === "H" ? col + step : col;
    if (nextR >= 0 && nextR < MAX_GRID && nextC >= 0 && nextC < MAX_GRID && solutionGrid[nextR]?.[nextC]) {
      return { row: nextR, col: nextC };
    }
    return null;
  };

  const handleKeyDown = (e: React.KeyboardEvent, r: number, c: number) => {
    if (!solutionGrid[r]?.[c] || showSolutions) return;

    const newGrid = userGrid.map(row => [...row]);

    if (e.key === "Backspace") {
      if (newGrid[r][c] !== "") {
        newGrid[r][c] = "";
        setUserGrid(newGrid);
      } else {
        const prev = getAdjacentCellInDirection(r, c, selectedDirection, -1);
        if (prev) {
          newGrid[prev.row][prev.col] = "";
          setUserGrid(newGrid);
          setSelectedCell({ row: prev.row, col: prev.col });
        }
      }
      e.preventDefault();
      return;
    }

    if (e.key === "ArrowRight") {
      if (c < MAX_GRID - 1 && solutionGrid[r][c + 1]) {
        setSelectedCell({ row: r, col: c + 1 });
        setSelectedDirection("H");
      }
      e.preventDefault();
      return;
    }
    if (e.key === "ArrowLeft") {
      if (c > 0 && solutionGrid[r][c - 1]) {
        setSelectedCell({ row: r, col: c - 1 });
        setSelectedDirection("H");
      }
      e.preventDefault();
      return;
    }
    if (e.key === "ArrowDown") {
      if (r < MAX_GRID - 1 && solutionGrid[r + 1]?.[c]) {
        setSelectedCell({ row: r + 1, col: c });
        setSelectedDirection("V");
      }
      e.preventDefault();
      return;
    }
    if (e.key === "ArrowUp") {
      if (r > 0 && solutionGrid[r - 1]?.[c]) {
        setSelectedCell({ row: r - 1, col: c });
        setSelectedDirection("V");
      }
      e.preventDefault();
      return;
    }

    const char = e.key.toUpperCase();
    if (/^[A-ZÀÈÉÌÒÓÙ]$/.test(char) || (e.key.length === 1 && /[a-zàèéìòóù]/.test(e.key))) {
      newGrid[r][c] = char;
      setUserGrid(newGrid);
      advanceCursorWithinWord(r, c);
      e.preventDefault();
    }
  };

  // Modified toggleSolutions: does NOT overwrite userGrid, simply toggles showSolutions preview state
  const toggleSolutions = () => {
    setShowSolutions(prev => !prev);
  };

  const verifyWords = () => {
    const newCorrectMap: Record<string, boolean> = {};
    let correctCount = 0;

    placedWords.forEach(pw => {
      const key = `${pw.word}-${pw.direction}-${pw.row}-${pw.col}`;
      let isWordCorrect = true;
      for (let k = 0; k < pw.word.length; k++) {
        const r = pw.direction === "V" ? pw.row! + k : pw.row!;
        const c = pw.direction === "H" ? pw.col! + k : pw.col!;
        const userVal = (userGrid[r]?.[c] || "").toUpperCase();
        if (userVal !== pw.word[k]) {
          isWordCorrect = false;
          break;
        }
      }
      if (isWordCorrect && pw.word.length > 0) {
        newCorrectMap[key] = true;
        correctCount++;
      }
    });

    setCorrectWordsMap(newCorrectMap);

    const status: Record<string, boolean> = {};
    for (let r = 0; r < MAX_GRID; r++) {
      for (let c = 0; c < MAX_GRID; c++) {
        if (solutionGrid[r]?.[c]) {
          const userVal = userGrid[r]?.[c] || "";
          if (userVal) {
            status[`${r},${c}`] = userVal === solutionGrid[r][c]!.letter;
          }
        }
      }
    }
    setVerificationStatus(status);

    if (correctCount === placedWords.length && placedWords.length > 0) {
      alert("Complimenti! Hai completato correttamente tutte le parole inserite nel cruciverba!");
    } else {
      alert(`Verifica completata (100% Locale): ${correctCount} su ${placedWords.length} parole inserite sono corrette.`);
    }
  };

  const clearGrid = () => {
    setUserGrid(Array(MAX_GRID).fill("").map(() => Array(MAX_GRID).fill("")));
    setVerificationStatus({});
    setCorrectWordsMap({});
    setShowSolutions(false);
  };

  const handlePrint = () => {
    window.print();
  };

  const isCellInSelectedWord = (r: number, c: number) => {
    if (!selectedWord) return false;
    const { row, col, direction, word } = selectedWord;
    const len = word.length;
    if (direction === "H") {
      return row === r && c >= col! && c < col! + len;
    } else {
      return col === c && r >= row! && r < row! + len;
    }
  };

  const horizontalWords = placedWords.filter(w => w.direction === "H").sort((a, b) => (a.number || 0) - (b.number || 0));
  const verticalWords = placedWords.filter(w => w.direction === "V").sort((a, b) => (a.number || 0) - (b.number || 0));

  return (
    <div className="min-h-screen bg-[#f7f6f2] text-stone-950 font-serif flex flex-col selection:bg-stone-900 selection:text-stone-100">
      
      {/* Header */}
      <header className="border-b-4 border-stone-900 py-6 px-4 md:px-8 text-center bg-white shadow-sm print:hidden">
        <div className="max-w-6xl mx-auto flex flex-col items-center justify-center">
          <div className="flex items-center gap-3 mb-1">
            <BookOpen className="w-8 h-8 text-stone-900" />
            <h1 className="text-3xl md:text-5xl font-black tracking-tight uppercase font-serif">
              Cruciverba Personale
            </h1>
          </div>
          <p className="text-sm md:text-base italic text-stone-600 font-sans">
            Crea e gioca con i tuoi schemi di parole crociate in italiano (100% Locale, Senza API o Token)
          </p>

          {/* Navigation Tabs */}
          <div className="mt-4 flex flex-wrap justify-center gap-3 font-sans">
            <button
              onClick={() => setActiveTab("setup")}
              className={`px-4 py-2 font-bold text-xs uppercase tracking-wider border-2 border-stone-950 transition flex items-center gap-2 ${
                activeTab === "setup" ? "bg-stone-950 text-white shadow" : "bg-white text-stone-900 hover:bg-stone-100"
              }`}
            >
              <PlusCircle className="w-4 h-4" />
              1. Inserisci / Modifica Parole & Definizioni
            </button>
            <button
              onClick={() => {
                if (placedWords.length > 0) setActiveTab("play");
                else handleGenerate();
              }}
              className={`px-4 py-2 font-bold text-xs uppercase tracking-wider border-2 border-stone-950 transition flex items-center gap-2 ${
                activeTab === "play" ? "bg-stone-950 text-white shadow" : "bg-white text-stone-900 hover:bg-stone-100"
              }`}
            >
              <Play className="w-4 h-4" />
              2. Gioca Cruciverba ({placedWords.length})
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 md:p-6">
        
        {/* SETUP TAB */}
        {activeTab === "setup" && (
          <div className="max-w-3xl mx-auto bg-white border-2 border-stone-900 p-6 md:p-8 shadow-[6px_6px_0px_0px_#1c1917]">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-bold uppercase tracking-wide flex items-center gap-2">
                <GridIcon className="w-6 h-6" /> Configura Parole con Definizioni
              </h2>
              <button
                onClick={() => setInputText(EXAMPLE_WORDS.join("\n"))}
                className="text-xs font-sans bg-stone-100 hover:bg-stone-200 text-stone-900 font-semibold px-3 py-1.5 border border-stone-400 transition"
              >
                Carica Esempio (15 parole)
              </button>
            </div>

            <p className="text-sm text-stone-600 mb-4 font-sans leading-relaxed">
              Inserisci le tue parole nel formato <code className="bg-stone-100 px-1.5 py-0.5 font-mono font-bold text-stone-900 border border-stone-300">PAROLA - Definizione</code> (una per riga). 
              Se inserisci solo la parola, il sistema genererà automaticamente un indizio con anagramma. Funziona interamente offline senza API o token!
            </p>

            <textarea
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              rows={12}
              placeholder="GATTO - Felino domestico&#10;TAVOLO - Mobile con piano d'appoggio&#10;COMPUTER"
              className="w-full font-mono text-sm uppercase p-4 border-2 border-stone-800 focus:outline-none focus:ring-1 focus:ring-stone-900 bg-[#fbfbfa] leading-relaxed"
            />

            {errorMsg && (
              <div className="mt-4 p-3 bg-red-50 border-l-4 border-red-600 text-red-800 text-xs font-sans">
                {errorMsg}
              </div>
            )}

            <div className="mt-6 flex justify-end gap-3 font-sans">
              {placedWords.length > 0 && (
                <button
                  onClick={() => setActiveTab("play")}
                  className="bg-stone-200 hover:bg-stone-300 text-stone-900 font-bold py-3 px-6 uppercase tracking-wider text-xs transition"
                >
                  Torna al Gioco
                </button>
              )}
              <button
                onClick={handleGenerate}
                className="bg-stone-900 hover:bg-stone-800 text-white font-sans font-bold py-3 px-8 uppercase tracking-wider text-sm flex items-center gap-2 transition shadow cursor-pointer"
              >
                <Play className="w-4 h-4 text-amber-300 fill-amber-300" />
                Genera Cruciverba & Gioca
              </button>
            </div>
          </div>
        )}

        {/* PLAY TAB */}
        {activeTab === "play" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            
            {/* Left Column: Controls & Discarded Words */}
            <div className="lg:col-span-4 flex flex-col gap-6 print:hidden">
              
              <div className="bg-white border-2 border-stone-900 p-5 shadow-[4px_4px_0px_0px_#1c1917] font-sans">
                <h3 className="text-sm font-bold uppercase tracking-wide mb-3 text-stone-900 border-b border-stone-200 pb-2 flex justify-between items-center">
                  <span>Controlli Gioco</span>
                  <button
                    onClick={() => setActiveTab("setup")}
                    className="text-xs text-stone-600 hover:text-stone-950 underline flex items-center gap-1 font-semibold"
                  >
                    <PlusCircle className="w-3.5 h-3.5" /> Modifica / Nuove Parole
                  </button>
                </h3>
                
                <div className="flex flex-col gap-2.5">
                  <button
                    onClick={verifyWords}
                    className="w-full flex items-center justify-between px-3.5 py-3 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold uppercase transition shadow cursor-pointer"
                  >
                    <span>Verifica Parole Giuste</span>
                    <CheckCheck className="w-4 h-4 text-emerald-200" />
                  </button>

                  <button
                    onClick={clearGrid}
                    className="w-full flex items-center justify-between px-3.5 py-3 bg-amber-100 hover:bg-amber-200 text-stone-900 border border-amber-300 text-xs font-bold uppercase transition cursor-pointer"
                  >
                    <span>Svuota Griglia</span>
                    <RotateCcw className="w-4 h-4 text-stone-700" />
                  </button>

                  <button
                    onClick={() => setActiveTab("setup")}
                    className="w-full flex items-center justify-between px-3.5 py-3 bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold uppercase transition cursor-pointer"
                  >
                    <span>Nuovo (Parole & Definizioni)</span>
                    <PlusCircle className="w-4 h-4 text-amber-300" />
                  </button>

                  <hr className="border-stone-200 my-1" />

                  <button
                    onClick={toggleSolutions}
                    className="w-full flex items-center justify-between px-3.5 py-2.5 border border-stone-400 hover:bg-stone-50 text-stone-900 text-xs font-bold uppercase transition"
                  >
                    <span>{showSolutions ? "Nascondi Soluzioni" : "Mostra Soluzioni"}</span>
                    {showSolutions ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>

                  <button
                    onClick={handleSaveSchema}
                    className="w-full flex items-center justify-between px-3.5 py-2.5 border border-stone-400 hover:bg-stone-50 text-stone-900 text-xs font-bold uppercase transition"
                  >
                    <span>Salva Schema</span>
                    <Download className="w-4 h-4 text-stone-700" />
                  </button>

                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full flex items-center justify-between px-3.5 py-2.5 border border-stone-400 hover:bg-stone-50 text-stone-900 text-xs font-bold uppercase transition"
                  >
                    <span>Carica Schema</span>
                    <Upload className="w-4 h-4 text-stone-700" />
                  </button>
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleFileLoad}
                    accept=".json"
                    className="hidden"
                  />

                  <button
                    onClick={handlePrint}
                    className="w-full flex items-center justify-between px-3.5 py-2.5 border border-stone-400 hover:bg-stone-50 text-stone-900 text-xs font-bold uppercase transition"
                  >
                    <span>Stampa Schema</span>
                    <Printer className="w-4 h-4 text-stone-700" />
                  </button>
                </div>
              </div>

              {/* Discarded Words Box */}
              {discardedWords.length > 0 && (
                <div className="bg-amber-50 border-2 border-amber-300 p-4 font-sans text-xs text-amber-900 shadow-[4px_4px_0px_0px_#fde68a]">
                  <div className="font-bold flex items-center gap-1.5 mb-1.5 uppercase tracking-wide">
                    <AlertTriangle className="w-4 h-4 text-amber-700" /> Parole Scartate ({discardedWords.length}):
                  </div>
                  <p className="text-stone-700 mb-2">
                    Non è stato possibile trovare incroci validi per queste parole nello schema:
                  </p>
                  <div className="flex flex-wrap gap-1 font-mono">
                    {discardedWords.map((dw, idx) => (
                      <span key={idx} className="bg-white px-2 py-0.5 border border-amber-200 text-stone-900 font-bold">
                        {dw}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Stats */}
              <div className="bg-white border-2 border-stone-900 p-4 font-sans text-xs text-stone-700 flex justify-between items-center">
                <span>Parole inserite nello schema:</span>
                <span className="font-mono font-bold text-sm text-stone-900">{placedWords.length}</span>
              </div>
            </div>

            {/* Right Column: Crossword Grid & Clues */}
            <div className="lg:col-span-8 flex flex-col gap-6">
              
              {/* Quick Action Toolbar above grid */}
              <div className="bg-white border-2 border-stone-900 p-3 shadow-[4px_4px_0px_0px_#1c1917] flex flex-wrap items-center justify-between gap-3 font-sans print:hidden">
                <div className="text-xs font-bold uppercase text-stone-800">
                  Azioni Rapide Cruciverba:
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={verifyWords}
                    className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold uppercase flex items-center gap-1.5 transition shadow cursor-pointer"
                  >
                    <CheckCheck className="w-3.5 h-3.5 text-emerald-200" /> Verifica Parole
                  </button>
                  <button
                    onClick={clearGrid}
                    className="px-3 py-1.5 bg-amber-100 hover:bg-amber-200 text-stone-900 border border-amber-300 text-xs font-bold uppercase flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Svuota Griglia
                  </button>
                  <button
                    onClick={() => setActiveTab("setup")}
                    className="px-3 py-1.5 bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold uppercase flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <PlusCircle className="w-3.5 h-3.5 text-amber-300" /> Nuove Parole & Definizioni
                  </button>
                </div>
              </div>

              {/* Print Header */}
              <div className="hidden print:flex flex-col mb-4 text-center">
                <h1 className="text-3xl font-black uppercase">Cruciverba Personalizzato</h1>
                <p className="text-sm italic">Soluzioni e Definizioni Enigmistische</p>
              </div>

              {/* Grid Container */}
              <div className="bg-white border-4 border-stone-900 p-4 md:p-6 shadow-[6px_6px_0px_0px_#1c1917] flex flex-col items-center justify-center overflow-x-auto">
                <div className="inline-block bg-stone-900 p-[1px]">
                  <div 
                    className="grid gap-[1px] bg-stone-900"
                    style={{ gridTemplateColumns: `repeat(${gridBounds.maxC - gridBounds.minC + 1}, minmax(0, 1fr))` }}
                  >
                    {Array.from({ length: gridBounds.maxR - gridBounds.minR + 1 }).map((_, rIdx) => {
                      const r = gridBounds.minR + rIdx;
                      return Array.from({ length: gridBounds.maxC - gridBounds.minC + 1 }).map((_, cIdx) => {
                        const c = gridBounds.minC + cIdx;
                        const cell = solutionGrid[r]?.[c];

                        if (!cell) {
                          return (
                            <div 
                              key={`${r}-${c}`} 
                              className="w-6 h-6 sm:w-8 sm:h-8 bg-stone-900" 
                            />
                          );
                        }

                        const isSelected = selectedCell?.row === r && selectedCell?.col === c;
                        const inWord = isCellInSelectedWord(r, c);
                        const displayVal = showSolutions ? (cell.letter || "") : (userGrid[r]?.[c] || "");
                        const isCorrect = verificationStatus[`${r},${c}`];

                        let bgClass = "bg-white";
                        if (showSolutions) {
                          bgClass = "bg-blue-50 text-blue-900";
                        } else if (isSelected) {
                          bgClass = "bg-amber-200 ring-2 ring-stone-900 z-10";
                        } else if (inWord) {
                          bgClass = "bg-amber-50";
                        }

                        if (!showSolutions && isCorrect !== undefined) {
                          bgClass = isCorrect ? "bg-emerald-100 text-emerald-900" : "bg-red-100 text-red-900";
                        }

                        return (
                          <div
                            key={`${r}-${c}`}
                            onClick={() => handleCellClick(r, c)}
                            className={`
                              relative w-6 h-6 sm:w-8 sm:h-8 flex items-center justify-center
                              cursor-pointer font-sans font-bold text-xs sm:text-base select-none transition-colors
                              ${bgClass}
                            `}
                          >
                            {cell.number && (
                              <span className="absolute top-[1px] left-[2px] text-[8px] sm:text-[10px] font-mono font-normal text-stone-500 leading-none">
                                {cell.number}
                              </span>
                            )}
                            <input
                              type="text"
                              maxLength={1}
                              value={displayVal}
                              disabled={showSolutions}
                              onChange={() => {}}
                              onKeyDown={(e) => handleKeyDown(e, r, c)}
                              ref={(el) => {
                                if (el) inputRefs.current.set(`${r},${c}`, el);
                                else inputRefs.current.delete(`${r},${c}`);
                              }}
                              className={`w-full h-full text-center bg-transparent uppercase focus:outline-none cursor-pointer ${
                                showSolutions ? "text-blue-700 font-semibold" : ""
                              }`}
                            />
                          </div>
                        );
                      });
                    })}
                  </div>
                </div>
              </div>

              {/* Clues Sections */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                
                {/* Orizzontali */}
                <div className="bg-white border-2 border-stone-900 p-5 shadow-[4px_4px_0px_0px_#1c1917]">
                  <h3 className="text-base font-bold uppercase tracking-wider mb-4 pb-2 border-b-2 border-stone-900 flex items-center justify-between">
                    <span>Orizzontali</span>
                    <span className="text-xs font-mono font-normal text-stone-600">({horizontalWords.length})</span>
                  </h3>
                  <div className="space-y-3 max-h-[350px] overflow-y-auto pr-1">
                    {horizontalWords.map((item, idx) => {
                      const isSel = selectedWord?.word === item.word && selectedWord?.direction === item.direction;
                      const wordKey = `${item.word}-${item.direction}-${item.row}-${item.col}`;
                      const isWordOk = correctWordsMap[wordKey];
                      return (
                        <div
                          key={`h-${idx}`}
                          onClick={() => handleClueClick(item)}
                          className={`p-2.5 text-xs sm:text-sm border transition cursor-pointer font-sans flex items-start justify-between gap-2 ${
                            isWordOk ? "border-emerald-600 bg-emerald-50" : isSel ? "border-stone-900 bg-amber-50 font-semibold" : "border-stone-200 hover:bg-stone-50"
                          }`}
                        >
                          <div>
                            <span className="font-mono font-bold mr-2 text-stone-900">{item.number}.</span>
                            <span className="text-stone-800">{item.definition}</span>
                            <span className="text-stone-400 font-mono text-[10px] ml-1">({item.word.length})</span>
                          </div>
                          {isWordOk && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Verticali */}
                <div className="bg-white border-2 border-stone-900 p-5 shadow-[4px_4px_0px_0px_#1c1917]">
                  <h3 className="text-base font-bold uppercase tracking-wider mb-4 pb-2 border-b-2 border-stone-900 flex items-center justify-between">
                    <span>Verticali</span>
                    <span className="text-xs font-mono font-normal text-stone-600">({verticalWords.length})</span>
                  </h3>
                  <div className="space-y-3 max-h-[350px] overflow-y-auto pr-1">
                    {verticalWords.map((item, idx) => {
                      const isSel = selectedWord?.word === item.word && selectedWord?.direction === item.direction;
                      const wordKey = `${item.word}-${item.direction}-${item.row}-${item.col}`;
                      const isWordOk = correctWordsMap[wordKey];
                      return (
                        <div
                          key={`v-${idx}`}
                          onClick={() => handleClueClick(item)}
                          className={`p-2.5 text-xs sm:text-sm border transition cursor-pointer font-sans flex items-start justify-between gap-2 ${
                            isWordOk ? "border-emerald-600 bg-emerald-50" : isSel ? "border-stone-900 bg-amber-50 font-semibold" : "border-stone-200 hover:bg-stone-50"
                          }`}
                        >
                          <div>
                            <span className="font-mono font-bold mr-2 text-stone-900">{item.number}.</span>
                            <span className="text-stone-800">{item.definition}</span>
                            <span className="text-stone-400 font-mono text-[10px] ml-1">({item.word.length})</span>
                          </div>
                          {isWordOk && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />}
                        </div>
                      );
                    })}
                  </div>
                </div>

              </div>

            </div>

          </div>
        )}

      </main>

      {/* Footer */}
      <footer className="mt-auto py-6 text-center text-xs text-stone-500 border-t border-stone-300 print:hidden font-sans">
        Cruciverba Personale • Funzionamento 100% Locale nel Browser (Senza API o Token)
      </footer>
    </div>
  );
}
