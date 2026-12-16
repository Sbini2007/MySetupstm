"use client";

import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ChevronRight,
  ClipboardList,
  FolderClosed,
  FolderPlus,
  LoaderCircle,
  Pencil,
  Plus,
  Save,
  Trash2,
  X,
} from "lucide-react";
import { SETUP_SECTIONS } from "@/lib/setup-sections";
import { tracks } from "@/lib/data";
import SetupDisplay from "@/components/SetupDisplay";

const SETUP_FIELDS = SETUP_SECTIONS.flatMap((section) => section.fields);

function emptySetupValues() {
  return Object.fromEntries(SETUP_FIELDS.map((field) => [field.suffix, String(field.default)]));
}

function requestJson(url, options) {
  return fetch(url, { cache: "no-store", ...options }).then(async (response) => {
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "Richiesta non riuscita.");
    return data;
  });
}

function formatDate(value) {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(`${value}T12:00:00`)
    : new Date(value);
  return Number.isNaN(date.getTime())
    ? "Data non disponibile"
    : new Intl.DateTimeFormat("it-IT", { dateStyle: "medium" }).format(date);
}

function getLocalDateValue() {
  const date = new Date();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export default function RaceSetupArchive() {
  const [folders, setFolders] = useState([]);
  const [selectedFolder, setSelectedFolder] = useState(null);
  const [savedSetups, setSavedSetups] = useState([]);
  const [loadingFolders, setLoadingFolders] = useState(true);
  const [loadingSetups, setLoadingSetups] = useState(false);
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [showSetupForm, setShowSetupForm] = useState(false);
  const [folderName, setFolderName] = useState("");
  const [trackSlug, setTrackSlug] = useState(tracks[0]?.slug || "");
  const [raceDate, setRaceDate] = useState(getLocalDateValue);
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [values, setValues] = useState(emptySetupValues);
  const [expandedSetup, setExpandedSetup] = useState(null);
  const [editingSetupId, setEditingSetupId] = useState(null);
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [statusMessage, setStatusMessage] = useState("");

  const refreshFolders = async () => {
    setLoadingFolders(true);
    setErrorMessage("");
    try {
      const data = await requestJson("/api/account/race-setups");
      setFolders(data.folders || []);
    } catch (error) {
      setErrorMessage(error.message);
    } finally {
      setLoadingFolders(false);
    }
  };

  useEffect(() => {
    refreshFolders();
  }, []);

  useEffect(() => {
    if (!selectedFolder) {
      setSavedSetups([]);
      setExpandedSetup(null);
      return;
    }

    let active = true;
    setLoadingSetups(true);
    setErrorMessage("");
    requestJson(`/api/account/race-setups/${selectedFolder.id}`)
      .then((data) => {
        if (active) setSavedSetups(data.setups || []);
      })
      .catch((error) => {
        if (active) setErrorMessage(error.message);
      })
      .finally(() => {
        if (active) setLoadingSetups(false);
      });

    return () => {
      active = false;
    };
  }, [selectedFolder]);

  const resetSetupForm = () => {
    setEditingSetupId(null);
    setTitle("");
    setNotes("");
    setRaceDate(getLocalDateValue());
    setValues(emptySetupValues());
  };

  const handleCreateFolder = async (event) => {
    event.preventDefault();
    if (!folderName.trim()) return;
    setBusy(true);
    setErrorMessage("");
    try {
      const data = await requestJson("/api/account/race-setups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: folderName.trim() }),
      });
      setFolderName("");
      setCreatingFolder(false);
      await refreshFolders();
      setSelectedFolder(data.folder);
    } catch (error) {
      setErrorMessage(error.message);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSetup = async (event) => {
    event.preventDefault();
    if (!selectedFolder) return;

    setBusy(true);
    setErrorMessage("");
    try {
      const isEditing = Boolean(editingSetupId);
      const endpoint = isEditing
        ? `/api/account/race-setups/${selectedFolder.id}/${editingSetupId}`
        : `/api/account/race-setups/${selectedFolder.id}`;
      const data = await requestJson(endpoint, {
        method: isEditing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          trackSlug,
          raceDate,
          notes: notes.trim(),
          values: Object.fromEntries(SETUP_FIELDS.map((field) => [field.suffix, Number(values[field.suffix])])),
        }),
      });
      if (isEditing) {
        setSavedSetups((current) => current.map((setup) => setup.id === data.setup.id ? data.setup : setup));
        setStatusMessage("Setup modificato.");
      } else {
        setSavedSetups((current) => [data.setup, ...current]);
        setFolders((current) => current.map((folder) => folder.id === selectedFolder.id
          ? { ...folder, setupCount: folder.setupCount + 1 }
          : folder));
        setStatusMessage("Setup gara salvato.");
      }
      setExpandedSetup(data.setup.id);
      setShowSetupForm(false);
      resetSetupForm();
    } catch (error) {
      setErrorMessage(error.message);
    } finally {
      setBusy(false);
    }
  };

  const handleEditSetup = (setup) => {
    setEditingSetupId(setup.id);
    setTrackSlug(setup.trackSlug);
    setRaceDate(setup.raceDate);
    setTitle(setup.title);
    setNotes(setup.notes || "");
    setValues(Object.fromEntries(SETUP_FIELDS.map((field) => [
      field.suffix,
      String(setup.values?.[`race_${field.suffix}`] ?? setup.values?.[field.suffix] ?? field.default),
    ])));
    setShowSetupForm(true);
    setErrorMessage("");
    setStatusMessage("");
  };

  const handleDeleteSetup = async (setup) => {
    if (!window.confirm(`Eliminare il setup "${setup.title}"?`)) return;
    setBusy(true);
    setErrorMessage("");
    try {
      await requestJson(`/api/account/race-setups/${selectedFolder.id}/${setup.id}`, { method: "DELETE" });
      setSavedSetups((current) => current.filter((entry) => entry.id !== setup.id));
      setFolders((current) => current.map((folder) => folder.id === selectedFolder.id
        ? { ...folder, setupCount: Math.max(0, folder.setupCount - 1) }
        : folder));
      if (expandedSetup === setup.id) setExpandedSetup(null);
      if (editingSetupId === setup.id) {
        resetSetupForm();
        setShowSetupForm(false);
      }
    } catch (error) {
      setErrorMessage(error.message);
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteFolder = async (folder) => {
    if (!window.confirm(`Eliminare la cartella setup "${folder.name}" e tutti i setup salvati?`)) return;
    setBusy(true);
    setErrorMessage("");
    try {
      await requestJson(`/api/account/race-setups/${folder.id}`, { method: "DELETE" });
      setFolders((current) => current.filter((entry) => entry.id !== folder.id));
      if (selectedFolder?.id === folder.id) setSelectedFolder(null);
    } catch (error) {
      setErrorMessage(error.message);
    } finally {
      setBusy(false);
    }
  };

  const selectedTrack = tracks.find((track) => track.slug === trackSlug);

  return (
    <section aria-labelledby="race-setup-archive-title" className="border-t border-white/10 py-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-violet-300">Archivio personale</p>
          <h3 id="race-setup-archive-title" className="mt-2 text-xl font-bold text-white">I miei setup</h3>
          <p className="mt-1 max-w-xl text-sm leading-relaxed text-zinc-500">
            Salva gli assetti che hai usato, organizzati per setup e circuito.
          </p>
        </div>
        {!selectedFolder && (
          <button
            type="button"
            onClick={() => setCreatingFolder((current) => !current)}
            className="inline-flex items-center gap-2 border border-white/15 px-3 py-2 text-sm font-semibold text-white transition hover:border-violet-300/50 hover:text-violet-200"
          >
            <FolderPlus size={16} aria-hidden="true" /> Nuovo setup
          </button>
        )}
      </div>

      {errorMessage && <p role="alert" className="mt-4 text-sm text-red-300">{errorMessage}</p>}
      {statusMessage && <p role="status" className="mt-4 text-sm text-emerald-300">{statusMessage}</p>}

      {creatingFolder && !selectedFolder && (
        <form onSubmit={handleCreateFolder} className="mt-5 flex flex-col gap-3 border-y border-white/10 py-4 sm:flex-row sm:items-end">
          <label className="min-w-0 flex-1 text-xs font-medium text-zinc-400" htmlFor="race-setup-folder-name">
            Nome setup
            <input
              id="race-setup-folder-name"
              autoFocus
              maxLength={60}
              value={folderName}
              onChange={(event) => setFolderName(event.target.value)}
              placeholder="Es. Setup 2026"
              className="mt-2 w-full border-b border-white/20 bg-transparent px-0 py-2 text-sm text-white outline-none placeholder:text-zinc-600 focus:border-violet-300"
            />
          </label>
          <div className="flex items-center gap-4">
            <button type="button" onClick={() => setCreatingFolder(false)} className="text-sm text-zinc-500 hover:text-white">Annulla</button>
            <button type="submit" disabled={busy || !folderName.trim()} className="inline-flex items-center gap-2 text-sm font-semibold text-violet-200 disabled:opacity-50">
              {busy ? <LoaderCircle size={15} className="animate-spin" /> : <Plus size={15} />}
              Crea
            </button>
          </div>
        </form>
      )}

      {loadingFolders ? (
        <p className="mt-6 text-sm text-zinc-500">Carico i setup...</p>
      ) : selectedFolder ? (
        <div className="mt-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
            <div className="min-w-0">
              <button
                type="button"
                onClick={() => {
                  setSelectedFolder(null);
                  setErrorMessage("");
                  setStatusMessage("");
                  setShowSetupForm(false);
                }}
                className="mb-3 inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 transition hover:text-white"
              >
                <ArrowLeft size={14} aria-hidden="true" /> Setup
              </button>
              <h4 className="truncate text-lg font-bold text-white">{selectedFolder.name}</h4>
              <p className="mt-1 text-xs text-zinc-500">{savedSetups.length} setup salvati</p>
            </div>
            <button
              type="button"
              onClick={() => {
                const nextVisible = !showSetupForm;
                if (nextVisible) resetSetupForm();
                setShowSetupForm(nextVisible);
                setStatusMessage("");
                setErrorMessage("");
              }}
              className="inline-flex items-center gap-2 border border-violet-300/40 px-3 py-2 text-sm font-semibold text-violet-100 transition hover:bg-violet-300/10"
            >
              <Plus size={15} aria-hidden="true" /> Salva setup gara
            </button>
          </div>

          {showSetupForm && (
            <form onSubmit={handleSaveSetup} className="mt-5 border border-white/10 bg-white/2 p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h5 className="text-sm font-semibold text-white">{editingSetupId ? "Modifica setup" : "Nuovo setup gara"}</h5>
                  <p className="mt-1 text-xs text-zinc-500">{editingSetupId ? "Correggi i parametri e salva le modifiche." : "Imposta i parametri che hai usato."}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowSetupForm(false);
                    resetSetupForm();
                  }}
                  aria-label="Chiudi form"
                  className="text-zinc-500 transition hover:text-white"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <label className="text-xs font-medium text-zinc-400">
                  Circuito
                  <select
                    required
                    value={trackSlug}
                    onChange={(event) => setTrackSlug(event.target.value)}
                    className="mt-2 w-full border-b border-white/20 bg-[#090a12] px-0 py-2 text-sm text-white outline-none focus:border-violet-300"
                  >
                    {tracks.map((track) => (
                      <option key={track.slug} value={track.slug}>{track.circuit} ({track.country})</option>
                    ))}
                  </select>
                </label>
                <label className="text-xs font-medium text-zinc-400">
                  Data gara
                  <input
                    type="date"
                    required
                    value={raceDate}
                    onChange={(event) => setRaceDate(event.target.value)}
                    className="mt-2 w-full border-b border-white/20 bg-transparent px-0 py-2 text-sm text-white outline-none focus:border-violet-300"
                  />
                </label>
                <label className="text-xs font-medium text-zinc-400">
                  Titolo (facoltativo)
                  <input
                    maxLength={80}
                    value={title}
                    onChange={(event) => setTitle(event.target.value)}
                    placeholder={selectedTrack ? `${selectedTrack.circuit} · Gara` : "Setup gara"}
                    className="mt-2 w-full border-b border-white/20 bg-transparent px-0 py-2 text-sm text-white outline-none placeholder:text-zinc-600 focus:border-violet-300"
                  />
                </label>
              </div>

              <div className="mt-5 space-y-5">
                {SETUP_SECTIONS.map((section) => (
                  <section key={section.title} className="border-t border-white/10 pt-4 first:border-0 first:pt-0">
                    <h6 className="mb-3 text-[10px] font-bold uppercase tracking-wider text-zinc-500">{section.title}</h6>
                    <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
                      {section.fields.map((field) => (
                        <label key={field.suffix} htmlFor={`saved-setup-${field.suffix}`} className="block text-[11px] font-medium text-zinc-400">
                          {field.label}
                          <output
                            htmlFor={`saved-setup-${field.suffix}`}
                            className="mt-1 flex items-center justify-between gap-3 text-xs font-semibold tabular-nums text-white"
                          >
                            <span>{values[field.suffix]}{field.unit}</span>
                          </output>
                          <span className="mt-2 block">
                            <input
                              id={`saved-setup-${field.suffix}`}
                              type="range"
                              min={field.min}
                              max={field.max}
                              step={field.step}
                              value={Number(values[field.suffix])}
                              onChange={(event) => setValues((current) => ({
                                ...current,
                                [field.suffix]: event.target.value,
                              }))}
                              className="h-2 w-full cursor-pointer accent-violet-400"
                            />
                          </span>
                        </label>
                      ))}
                    </div>
                  </section>
                ))}
              </div>

              <label className="mt-5 block text-xs font-medium text-zinc-400">
                Note gara (facoltative)
                <textarea
                  maxLength={500}
                  rows={2}
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  placeholder="Condizioni, risultato o sensazioni in pista"
                  className="mt-2 w-full resize-y border-b border-white/20 bg-transparent px-0 py-2 text-sm text-white outline-none placeholder:text-zinc-600 focus:border-violet-300"
                />
              </label>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-zinc-600">{SETUP_FIELDS.length} parametri richiesti per salvare lo snapshot completo.</p>
                <button
                  type="submit"
                  disabled={busy || !trackSlug || !raceDate}
                  className="inline-flex items-center gap-2 bg-violet-300 px-4 py-2 text-sm font-semibold text-[#100e18] transition hover:bg-violet-200 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {busy ? <LoaderCircle size={15} className="animate-spin" /> : <Save size={15} />}
                  {busy ? "Salvataggio..." : editingSetupId ? "Salva modifiche" : "Salva setup"}
                </button>
              </div>
            </form>
          )}

          {loadingSetups ? (
            <p className="mt-6 text-sm text-zinc-500">Carico i setup...</p>
          ) : savedSetups.length ? (
            <div className="mt-5 divide-y divide-white/8 border-y border-white/8">
              {savedSetups.map((setup) => {
                const isExpanded = expandedSetup === setup.id;
                const setupTrack = tracks.find((track) => track.slug === setup.trackSlug);
                const displaySetup = Object.fromEntries(SETUP_FIELDS.map((field) => [
                  `race_${field.suffix}`,
                  setup.values?.[`race_${field.suffix}`] ?? setup.values?.[field.suffix],
                ]));
                return (
                  <article key={setup.id} className="py-4">
                    <div className="flex items-start gap-3">
                      <button
                        type="button"
                        onClick={() => setExpandedSetup((current) => current === setup.id ? null : setup.id)}
                        aria-expanded={isExpanded}
                        className="flex min-w-0 flex-1 items-start gap-3 text-left"
                      >
                        <ClipboardList size={19} className="mt-0.5 shrink-0 text-violet-200/80" strokeWidth={1.6} />
                        <span className="min-w-0 flex-1">
                          <span className="block wrap-break-word text-sm font-semibold text-white">{setup.title}</span>
                          <span className="mt-1 block text-xs text-violet-200/80">{setup.trackName} ({setup.country}) · {formatDate(setup.raceDate)}</span>
                          {setup.notes && <span className="mt-2 block wrap-break-word text-xs leading-relaxed text-zinc-500">{setup.notes}</span>}
                        </span>
                        <ChevronRight size={17} className={`mt-0.5 shrink-0 text-zinc-600 transition ${isExpanded ? "rotate-90" : ""}`} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleEditSetup(setup)}
                        disabled={busy}
                        aria-label={`Modifica setup ${setup.title}`}
                        title="Modifica setup"
                        className="shrink-0 p-1 text-zinc-500 transition hover:text-violet-200 disabled:opacity-40"
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteSetup(setup)}
                        disabled={busy}
                        aria-label={`Elimina setup ${setup.title}`}
                        title="Elimina setup"
                        className="shrink-0 p-1 text-zinc-600 transition hover:text-red-300 disabled:opacity-40"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                    {isExpanded && (
                      <div className="mt-4 border-t border-white/8 pt-4">
                        <SetupDisplay
                          setup={displaySetup}
                          isAuthorized={true}
                          track={setupTrack}
                          trackName={setup.trackName}
                          slug={setup.trackSlug}
                          initialTab="race"
                          showTabs={false}
                        />
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="mt-8 border-y border-white/10 py-8 text-center">
              <ClipboardList className="mx-auto text-zinc-600" size={24} strokeWidth={1.5} />
              <p className="mt-3 text-sm font-medium text-zinc-300">Nessun setup salvato in questa cartella</p>
              <p className="mt-1 text-xs text-zinc-600">Aggiungi i parametri che hai usato in una gara.</p>
            </div>
          )}
        </div>
      ) : loadingFolders ? null : folders.length ? (
        <div className="mt-6 divide-y divide-white/8 border-y border-white/8">
          {folders.map((folder) => (
            <article key={folder.id} className="flex items-center gap-3 py-3">
              <button
                type="button"
                onClick={() => {
                  setSelectedFolder(folder);
                  setErrorMessage("");
                  setStatusMessage("");
                }}
                className="group flex min-w-0 flex-1 items-center gap-3 py-1 text-left"
              >
                <FolderClosed size={20} className="shrink-0 text-violet-200/80" strokeWidth={1.6} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-white transition group-hover:text-violet-200">{folder.name}</span>
                  <span className="mt-1 block text-xs text-zinc-600">{folder.setupCount} setup · creato il {formatDate(folder.createdAt)}</span>
                </span>
                <ChevronRight size={17} className="shrink-0 text-zinc-600 transition group-hover:translate-x-0.5 group-hover:text-violet-200" />
              </button>
              <button
                type="button"
                onClick={() => handleDeleteFolder(folder)}
                disabled={busy}
                aria-label={`Elimina cartella setup ${folder.name}`}
                title="Elimina cartella setup"
                className="shrink-0 p-2 text-zinc-600 transition hover:text-red-300 disabled:opacity-40"
              >
                <Trash2 size={15} />
              </button>
            </article>
          ))}
        </div>
      ) : (
        <div className="mt-6 border-y border-white/10 py-8 text-center">
          <FolderPlus className="mx-auto text-zinc-600" size={25} strokeWidth={1.5} />
          <p className="mt-3 text-sm font-medium text-zinc-300">Crea il tuo primo setup</p>
          <p className="mt-1 text-xs text-zinc-600">Qui potrai conservare i tuoi assetti.</p>
        </div>
      )}
    </section>
  );
}