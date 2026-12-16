"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { LoaderCircle, Pencil, Save, UserRound, X } from "lucide-react";
import NavBar from "@/components/NavBar";
import Footer from "@/components/Footer";
import RaceSetupArchive from "@/components/RaceSetupArchive";
import { useAuth } from "@/lib/client-auth";
import { canAccessSetups, canManageSetups, getUserRole, ROLE_BADGES } from "@/lib/rbac";

export default function AccountPage() {
  const { user, status, logout, update } = useAuth();
  const [name, setName] = useState("");
  const [savedName, setSavedName] = useState("");
  const [description, setDescription] = useState("");
  const [savedDescription, setSavedDescription] = useState("");
  const [profileImage, setProfileImage] = useState("");
  const [editingProfile, setEditingProfile] = useState(false);
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [savingAvatar, setSavingAvatar] = useState(false);
  const avatarInputRef = useRef(null);

  useEffect(() => {
    if (!user?.email) return;
    let active = true;
    const initialName = user.name || "";
    setName(initialName);
    setSavedName(initialName);
    setProfileImage(user.image || "");

    fetch("/api/user/profile", { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || "Impossibile caricare il profilo.");
        if (!active) return;
        const profileName = data.name || initialName;
        setName(profileName);
        setSavedName(profileName);
        setDescription(data.description || "");
        setSavedDescription(data.description || "");
        setProfileImage(data.image || user.image || "");
      })
      .catch((error) => {
        if (active) setMessage(error.message || "Impossibile caricare il profilo.");
      });

    return () => {
      active = false;
    };
  }, [user?.email, user?.name, user?.image]);

  const userRole = getUserRole(user);
  const badgeInfo = ROLE_BADGES[userRole] || ROLE_BADGES.user;

  const handleUpdateProfile = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    setMessage("");

    try {
      const res = await fetch("/api/user/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), description: description.trim() }),
      });
      const responseText = await res.text();
      let data = {};
      if (responseText) {
        try {
          data = JSON.parse(responseText);
        } catch {
          throw new Error("Il server ha restituito una risposta non valida. Riprova.");
        }
      }
      if (!res.ok) {
        throw new Error(data.error || `Errore durante l'aggiornamento (codice ${res.status}).`);
      }

      const updatedName = data.name || name.trim();
      const updatedDescription = data.description || "";
      setName(updatedName);
      setSavedName(updatedName);
      setDescription(updatedDescription);
      setSavedDescription(updatedDescription);
      setEditingProfile(false);
      setMessage("Profilo aggiornato con successo.");
      await update();
      setTimeout(() => setMessage(""), 3500);
    } catch (error) {
      setMessage(error.message || "Errore di connessione.");
    } finally {
      setSaving(false);
    }
  };

  const handleAvatarChange = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setSavingAvatar(true);
    setMessage("");
    try {
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
        throw new Error("Scegli un'immagine JPG, PNG o WebP.");
      }
      if (file.size > 10 * 1024 * 1024) {
        throw new Error("L'immagine originale deve pesare meno di 10 MB.");
      }

      const bitmap = await createImageBitmap(file);
      const scale = Math.min(1, 512 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();
      const image = canvas.toDataURL("image/webp", 0.82);
      if (image.length > 350_000) {
        throw new Error("Immagine troppo pesante anche dopo la compressione. Scegline un'altra.");
      }

      const response = await fetch("/api/user/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Impossibile aggiornare la foto profilo.");
      setProfileImage(data.image || image);
      setMessage("Foto profilo aggiornata.");
      await update();
      setTimeout(() => setMessage(""), 3500);
    } catch (error) {
      setMessage(error.message || "Impossibile aggiornare la foto profilo.");
    } finally {
      setSavingAvatar(false);
      if (avatarInputRef.current) avatarInputRef.current.value = "";
    }
  };

  return (
    <div className="min-h-screen bg-[#07070a] text-zinc-100 flex flex-col justify-between">
      <div>
        <NavBar />

        <main className="mx-auto w-full max-w-5xl px-4 pb-24 pt-28 sm:px-6">
          {/* Header */}
          <div className="mb-8 sm:mb-10">
            <h1 className="text-3xl font-black tracking-tight text-white sm:text-4xl">
              Il tuo account
            </h1>
          </div>

          {status === "loading" ? (
            null
          ) : user ? (
            /* Logged in state */
            <div className="max-w-3xl">
              <section className="border-b border-white/10 pb-7">
                <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:gap-6">
                  <div className="group relative h-24 w-24 shrink-0">
                    <div className="relative h-full w-full overflow-hidden rounded-full border border-white/15 bg-white/5">
                      {profileImage ? (
                        <Image
                          src={profileImage}
                          alt={`Foto profilo di ${savedName || user.name || "utente"}`}
                          fill
                          unoptimized
                          sizes="96px"
                          className="object-cover"
                        />
                      ) : (
                        <UserRound className="absolute inset-0 m-auto text-zinc-500" size={34} strokeWidth={1.4} />
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => avatarInputRef.current?.click()}
                      disabled={savingAvatar}
                      aria-label="Cambia foto profilo"
                      title="Cambia foto profilo"
                      className="absolute inset-0 grid place-items-center rounded-full bg-black/65 text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 disabled:opacity-70"
                    >
                      {savingAvatar ? <LoaderCircle size={20} className="animate-spin" /> : <Pencil size={19} />}
                    </button>
                    <input
                      ref={avatarInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleAvatarChange}
                      className="sr-only"
                      aria-label="Scegli una nuova foto profilo"
                    />
                  </div>

                  <div className="min-w-0 flex-1">
                    {editingProfile ? (
                      <form onSubmit={handleUpdateProfile} className="space-y-4">
                        <label htmlFor="account-name" className="block text-xs font-medium text-zinc-400">
                          Nome
                          <input
                            id="account-name"
                            type="text"
                            maxLength={80}
                            value={name}
                            onChange={(event) => setName(event.target.value)}
                            placeholder="Il tuo nome pilota"
                            className="mt-1 w-full border-b border-white/20 bg-transparent px-0 py-2 text-lg font-bold text-white outline-none transition placeholder:text-zinc-600 focus:border-violet-400"
                          />
                        </label>
                        <label htmlFor="account-description" className="block text-xs font-medium text-zinc-400">
                          Descrizione
                          <textarea
                            id="account-description"
                            maxLength={240}
                            rows={2}
                            value={description}
                            onChange={(event) => setDescription(event.target.value)}
                            placeholder="Scrivi una breve descrizione"
                            className="mt-1 w-full resize-y border-b border-white/20 bg-transparent px-0 py-2 text-sm text-zinc-200 outline-none transition placeholder:text-zinc-600 focus:border-violet-400"
                          />
                        </label>
                        <div className="flex flex-wrap items-center gap-4">
                          <button
                            type="submit"
                            disabled={saving || !name.trim()}
                            className="inline-flex items-center gap-2 text-sm font-semibold text-violet-300 transition hover:text-violet-200 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {saving ? <LoaderCircle size={15} className="animate-spin" /> : <Save size={15} />}
                            {saving ? "Salvataggio..." : "Salva profilo"}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setName(savedName);
                              setDescription(savedDescription);
                              setEditingProfile(false);
                              setMessage("");
                            }}
                            className="inline-flex items-center gap-1.5 text-sm text-zinc-500 transition hover:text-white"
                          >
                            <X size={15} /> Annulla
                          </button>
                        </div>
                      </form>
                    ) : (
                      <>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                          <h2 className="wrap-break-word text-xl font-bold text-white">
                            {savedName || user.name || "Pilota MySetups"}
                          </h2>
                          <button
                            type="button"
                            onClick={() => {
                              setMessage("");
                              setEditingProfile(true);
                            }}
                            aria-label="Modifica nome e descrizione"
                            title="Modifica nome e descrizione"
                            className="grid h-8 w-8 place-items-center text-zinc-500 transition hover:text-violet-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
                          >
                            <Pencil size={15} />
                          </button>
                          <span className="text-[10px] font-medium uppercase tracking-[0.16em] text-zinc-500">
                            {badgeInfo.label}
                          </span>
                        </div>
                        <p className="mt-1 min-h-5 whitespace-pre-wrap text-sm leading-relaxed text-zinc-400">
                          {savedDescription || "Aggiungi una breve descrizione al tuo profilo."}
                        </p>
                        <p className="mt-2 break-all text-xs text-zinc-600">{user.email}</p>
                        <p className="mt-3 text-xs text-zinc-500">
                          {canAccessSetups(user)
                            ? canManageSetups(user) ? "Puoi visualizzare e gestire i setup." : "Puoi visualizzare i setup."
                            : "L'accesso ai setup non è attivo sul tuo account."}
                        </p>
                      </>
                    )}
                    {message && <p role="status" className="mt-3 text-sm text-emerald-400">{message}</p>}
                  </div>
                </div>
              </section>

              <RaceSetupArchive />

              <button
                type="button"
                onClick={logout}
                className="border-t border-white/10 pt-5 text-sm font-medium text-zinc-400 transition hover:text-red-400"
              >
                Esci dal tuo account
              </button>
            </div>
          ) : (
            /* Unauthenticated state */
            <div className="max-w-xl py-4">
              <h2 className="text-xl font-bold text-white">Accedi al tuo account</h2>
              <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                Accedi per gestire il tuo profilo e visualizzare i setup.
              </p>
              <div className="mt-5 flex flex-wrap gap-x-6 gap-y-3 text-sm font-semibold">
                <Link href="/login" className="text-violet-300 transition hover:text-violet-200">
                  Accedi
                </Link>
                <Link href="/register" className="text-zinc-400 transition hover:text-white">
                  Crea un account
                </Link>
              </div>
            </div>
          )}
        </main>
      </div>

      <Footer />
    </div>
  );
}
