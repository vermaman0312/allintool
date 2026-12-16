"use client";

import { useState } from "react";
import { PDFDocument } from "@cantoo/pdf-lib";
import { Download, Eye, EyeOff, FileText, Lock, ShieldCheck, Trash2 } from "lucide-react";
import { toneStyle } from "@/lib/tones";
import { toolInputClass } from "../shared/copy-button";
import { downloadBlob } from "../shared/download";
import { Dropzone } from "../shared/dropzone";
import { baseName, errorMessage, formatBytes, isPdfFile } from "../shared/files";
import { Button, Notice, OptionGroup, Panel, Steps, ToolHeader } from "../shared/ui";

type EncryptionAlgo = "AES-256" | "AES-128";
const STEPS = ["Upload", "Protect", "Download"];

export function ProtectPdfTool() {
  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState<number | null>(null);
  const [userPassword, setUserPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [ownerPassword, setOwnerPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const [algorithm, setAlgorithm] = useState<EncryptionAlgo>("AES-256");
  const [allowPrint, setAllowPrint] = useState(true);
  const [allowCopy, setAllowCopy] = useState(false);
  const [allowModify, setAllowModify] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [doneName, setDoneName] = useState<string | null>(null);

  const handleFile = async (files: File[]) => {
    const picked = files[0];
    if (!picked) return;
    setError(null);
    setDoneName(null);
    setFile(picked);
    setPageCount(null);
    try {
      const bytes = await picked.arrayBuffer();
      const doc = await PDFDocument.load(bytes);
      setPageCount(doc.getPageCount());
    } catch (err) {
      setError(errorMessage(err, "Could not open this PDF. Make sure it isn't already encrypted or damaged."));
    }
  };

  const reset = () => {
    setFile(null);
    setPageCount(null);
    setError(null);
    setDoneName(null);
  };

  const handleProtect = async () => {
    if (!file) return;
    setError(null);
    setDoneName(null);

    if (!userPassword.trim()) {
      setError("Enter a password to open the PDF.");
      return;
    }
    if (userPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setBusy(true);
    try {
      const bytes = await file.arrayBuffer();
      const doc = await PDFDocument.load(bytes);
      await doc.encrypt({
        userPassword,
        ownerPassword: ownerPassword.trim() || userPassword,
        algorithm,
        permissions: {
          printing: allowPrint ? "highResolution" : false,
          copying: allowCopy,
          modifying: allowModify,
          annotating: allowModify,
          fillingForms: allowModify,
          contentAccessibility: true,
          documentAssembly: allowModify,
        },
      });
      const encrypted = await doc.save();
      const outName = `${baseName(file.name)}-protected.pdf`;
      downloadBlob(new Blob([new Uint8Array(encrypted)], { type: "application/pdf" }), outName);
      setDoneName(outName);
    } catch (err) {
      setError(errorMessage(err, "Failed to encrypt the PDF."));
    } finally {
      setBusy(false);
    }
  };

  const step = !file ? 0 : doneName ? 2 : 1;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <ToolHeader
        icon={Lock}
        tone="pdf"
        title="Protect PDF"
        description="Lock any PDF with password encryption and permission controls directly in your browser."
      >
        <Steps steps={STEPS} current={step} />
      </ToolHeader>

      {!file ? (
        <Dropzone
          accept=".pdf,application/pdf"
          multiple={false}
          icon={FileText}
          buttonLabel="Choose PDF"
          validate={(f) => (isPdfFile(f) ? null : "Please select a .pdf file.")}
          onFiles={handleFile}
          title="Drop a PDF here to password-protect it"
          hint="Encrypted locally using AES-256 or AES-128 — your file never leaves your device."
        />
      ) : (
        <div className="flex flex-col gap-4">
          <Panel className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span
                style={toneStyle("pdf")}
                className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-(--tone)/12 text-(--tone) ring-1 ring-(--tone)/20"
              >
                <FileText className="size-5" aria-hidden />
              </span>
              <div>
                <p className="text-sm font-semibold text-sidebar-fg-strong">{file.name}</p>
                <p className="text-xs text-sidebar-fg">
                  {formatBytes(file.size)}
                  {pageCount !== null ? ` · ${pageCount} ${pageCount === 1 ? "page" : "pages"}` : ""}
                </p>
              </div>
            </div>
            <Button variant="ghost" size="sm" onClick={reset} disabled={busy}>
              <Trash2 className="size-4" aria-hidden />
              Change file
            </Button>
          </Panel>

          <Panel className="flex flex-col gap-5">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-sidebar-fg-strong">Password &amp; Encryption</h3>
              <button
                type="button"
                onClick={() => setShowPasswords((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-sidebar-fg transition-colors hover:text-sidebar-fg-strong"
              >
                {showPasswords ? <EyeOff className="size-3.5" aria-hidden /> : <Eye className="size-3.5" aria-hidden />}
                {showPasswords ? "Hide passwords" : "Show passwords"}
              </button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="flex flex-col gap-1.5 text-sm font-medium text-sidebar-fg-strong">
                Open password *
                <input
                  type={showPasswords ? "text" : "password"}
                  value={userPassword}
                  onChange={(e) => setUserPassword(e.target.value)}
                  placeholder="Required to open PDF"
                  className={toolInputClass}
                />
              </label>

              <label className="flex flex-col gap-1.5 text-sm font-medium text-sidebar-fg-strong">
                Confirm open password *
                <input
                  type={showPasswords ? "text" : "password"}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className={toolInputClass}
                />
              </label>
            </div>

            <label className="flex flex-col gap-1.5 text-sm font-medium text-sidebar-fg-strong">
              <span>
                Owner password <span className="font-normal text-sidebar-fg">(optional — defaults to open password)</span>
              </span>
              <input
                type={showPasswords ? "text" : "password"}
                value={ownerPassword}
                onChange={(e) => setOwnerPassword(e.target.value)}
                placeholder="Separate password to bypass permission locks"
                className={toolInputClass}
              />
            </label>

            <OptionGroup<EncryptionAlgo>
              label="Encryption algorithm"
              value={algorithm}
              onChange={setAlgorithm}
              options={[
                { value: "AES-256", label: "AES-256", hint: "Strongest modern encryption" },
                { value: "AES-128", label: "AES-128", hint: "Wider legacy reader support" },
              ]}
            />

            <fieldset className="min-w-0">
              <legend className="mb-2 text-xs font-semibold tracking-wider text-sidebar-label uppercase">
                Document permissions
              </legend>
              <div className="grid gap-2 sm:grid-cols-3">
                {[
                  { label: "Allow printing", checked: allowPrint, set: setAllowPrint },
                  { label: "Allow copying text", checked: allowCopy, set: setAllowCopy },
                  { label: "Allow editing", checked: allowModify, set: setAllowModify },
                ].map((item) => (
                  <label
                    key={item.label}
                    className="flex cursor-pointer items-center gap-2.5 rounded-2xl border border-sidebar-border bg-sidebar-accent/50 px-3.5 py-2.5 text-sm font-medium text-sidebar-fg-strong transition-colors hover:border-primary/40"
                  >
                    <input
                      type="checkbox"
                      checked={item.checked}
                      onChange={(e) => item.set(e.target.checked)}
                      className="size-4 accent-primary"
                    />
                    {item.label}
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
              <Button variant="primary" size="lg" loading={busy} onClick={handleProtect}>
                <Download className="size-4" aria-hidden />
                {busy ? "Encrypting..." : "Encrypt & Download PDF"}
              </Button>
            </div>
          </Panel>
        </div>
      )}

      {error && <Notice tone="danger">{error}</Notice>}
      {doneName && (
        <Notice tone="success">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="size-4" aria-hidden />
            Saved encrypted PDF as <strong>{doneName}</strong>.
          </span>
        </Notice>
      )}
    </div>
  );
}
