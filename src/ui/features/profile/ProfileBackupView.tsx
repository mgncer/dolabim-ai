import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Cpu, Download, Database, RotateCcw, Trash2, Upload } from 'lucide-react';
import type { BackupImportMode, BackupManifest } from '../../../core/domain/backup.ts';
import type { ModelCacheStatus, SegmentationModelId } from '../../../core/ports/segmentationPort.ts';
import { sharedSegmenter } from '../../../adapters/vision/onnxSegmenterAdapter.ts';
import { EditorialDialog } from '../../components/EditorialDialog.tsx';
import { useWardrobeStore } from '../../state/useWardrobeStore.ts';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const ProfileBackupView: React.FC = () => {
  const summary = useWardrobeStore((s) => s.storageSummary);
  const garments = useWardrobeStore((s) => s.garments);
  const exportBackup = useWardrobeStore((s) => s.exportBackup);
  const inspectBackup = useWardrobeStore((s) => s.inspectBackup);
  const importBackup = useWardrobeStore((s) => s.importBackup);
  const removeSeedItems = useWardrobeStore((s) => s.removeSeedItems);
  const reloadSeedItems = useWardrobeStore((s) => s.reloadSeedItems);
  const resetAllData = useWardrobeStore((s) => s.resetAllData);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [pendingManifest, setPendingManifest] = useState<BackupManifest | null>(null);
  const [importMode, setImportMode] = useState<BackupImportMode>('replace');
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [modelStatuses, setModelStatuses] = useState<ModelCacheStatus[]>([]);

  const refreshModelStatuses = useCallback(async () => {
    try {
      const statuses = await sharedSegmenter.getCacheStatuses();
      setModelStatuses(statuses);
    } catch {
      setModelStatuses([]);
    }
  }, []);

  useEffect(() => {
    void refreshModelStatuses();
  }, [refreshModelStatuses]);

  const handleClearModel = async (modelId?: SegmentationModelId) => {
    setBusy(true);
    setError(null);
    try {
      await sharedSegmenter.clearCache(modelId);
      await refreshModelStatuses();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Model önbelleği temizlenemedi.');
    } finally {
      setBusy(false);
    }
  };

  const seedCount = garments.filter((g) => g.isSeedCatalog).length;

  const handleExport = async () => {
    setBusy(true);
    setError(null);
    try {
      const result = await exportBackup();
      triggerDownload(result.blob, result.filename);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Yedek oluşturulamadı.');
    } finally {
      setBusy(false);
    }
  };

  const handleSelectBackupFile = async (file: File) => {
    setBusy(true);
    setError(null);
    try {
      const inspection = await inspectBackup(file);
      if (!inspection.valid || !inspection.manifest) {
        setError(inspection.errors.join(' ') || 'Geçersiz yedek dosyası.');
        return;
      }
      setPendingFile(file);
      setPendingManifest(inspection.manifest);
      setImportMode('replace');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Yedek dosyası okunamadı.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmImport = async () => {
    if (!pendingFile) return;
    setBusy(true);
    setError(null);
    try {
      await importBackup(pendingFile, importMode);
      setPendingFile(null);
      setPendingManifest(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Yedek geri yüklenemedi.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-6 max-w-3xl pb-12">
      <header className="border-b border-[var(--border-hairline)] pb-5">
        <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--ink-muted)]">
          Cihaz İçi Yönetim
        </p>
        <h1 className="mt-1 font-editorial text-[clamp(1.85rem,1.4rem+1.8vw,2.75rem)] font-medium leading-none text-[var(--ink-primary)]">
          Profil &amp; Yedekleme
        </h1>
      </header>

      {error && (
        <div role="alert" className="rounded-lg border border-[#E5B8B8] bg-[#FDF2F2] px-4 py-3 text-sm text-[#8B2626]">
          {error}
        </div>
      )}

      {/* Yerel Depolama Özeti */}
      <section className="rounded-xl border border-[var(--border-hairline)] bg-white p-5">
        <div className="flex items-center gap-2 text-sm font-medium text-[var(--ink-primary)]">
          <Database className="h-4 w-4 text-[var(--ink-secondary)]" />
          <h2>IndexedDB Yerel Depolama Özeti</h2>
        </div>
        <p className="mt-1 text-xs text-[var(--ink-muted)]">
          Tüm fotoğraflar ve kayıtlar yalnızca bu tarayıcıda tutulur; buluta veya ücretli bir API&apos;ye gönderilmez.
        </p>

        <dl className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-4 border-t border-[var(--border-hairline)] pt-4 tabular-nums">
          <div>
            <dt className="text-[11px] text-[var(--ink-muted)]">Aktif Parça</dt>
            <dd className="mt-0.5 text-xl font-medium text-[var(--ink-primary)]">{summary.activeCount}</dd>
          </div>
          <div>
            <dt className="text-[11px] text-[var(--ink-muted)]">Arşivlenen</dt>
            <dd className="mt-0.5 text-xl font-medium text-[var(--ink-primary)]">{summary.archivedCount}</dd>
          </div>
          <div>
            <dt className="text-[11px] text-[var(--ink-muted)]">Görsel Blob</dt>
            <dd className="mt-0.5 text-xl font-medium text-[var(--ink-primary)]">{summary.blobCount}</dd>
          </div>
          <div>
            <dt className="text-[11px] text-[var(--ink-muted)]">Toplam Boyut</dt>
            <dd className="mt-0.5 text-xl font-medium text-[var(--ink-primary)]">
              {formatBytes(summary.totalBlobBytes)}
            </dd>
          </div>
        </dl>
      </section>

      {/* Yerel AI Segmentasyon Modelleri (Cache API) */}
      <section className="rounded-xl border border-[var(--border-hairline)] bg-white p-5 flex flex-col gap-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-medium text-[var(--ink-primary)]">
            <Cpu className="h-4 w-4 text-[var(--ink-secondary)]" />
            <h2>Yerel AI Segmentasyon Modelleri (Cache API)</h2>
          </div>
          {modelStatuses.some((m) => m.cached) && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleClearModel()}
              className="text-xs font-medium text-[#9B2C2C] hover:underline cursor-pointer disabled:opacity-50"
            >
              Önbelleği Temizle
            </button>
          )}
        </div>
        <p className="text-xs text-[var(--ink-muted)]">
          Modeller yalnızca ilk arka plan silme işleminde tarayıcınıza indirilir ve çevrimdışı kullanım için yerel önbellekte saklanır.
        </p>
        <ul className="divide-y divide-[var(--border-hairline)] border-t border-[var(--border-hairline)]">
          {modelStatuses.map((m) => (
            <li key={m.modelId} className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <p className="font-medium text-[var(--ink-primary)]">{m.label}</p>
                <p className="text-[var(--ink-muted)]">
                  Lisans: {m.license} · Tahmini boyut: ~{m.approxSizeMB} MB
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className={`tabular-nums font-medium ${m.cached ? 'text-[#1F6A4A]' : 'text-[var(--ink-muted)]'}`}>
                  {m.cached ? `Önbellekte (${formatBytes(m.sizeBytes)})` : 'Henüz indirilmedi'}
                </span>
                {m.cached && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleClearModel(m.modelId)}
                    className="rounded-md border border-[var(--border-hairline)] px-2.5 py-1 text-[11px] text-[var(--ink-secondary)] hover:bg-[#F3F1EC] cursor-pointer"
                  >
                    Sil
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>

      {/* Tam Yedek Dışa / İçe Aktarma */}
      <section className="rounded-xl border border-[var(--border-hairline)] bg-white p-5 flex flex-col gap-4">
        <div>
          <h2 className="text-sm font-medium text-[var(--ink-primary)]">
            Fotoğraflar Dahil Tek Dosya Yedek (.dolabim.zip)
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-[var(--ink-muted)]">
            Kıyafet verileriniz, kombinleriniz ve orijinal/şeffaf PNG görselleriniz tek bir ZIP dosyasında dışa aktarılır. Cihaz değiştirirken veya verileri sıfırlamadan önce yedek alabilirsiniz.
          </p>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".zip,.dolabim.zip,application/zip"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void handleSelectBackupFile(file);
            e.target.value = '';
          }}
        />

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleExport()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[var(--accent-primary)] px-4 text-sm font-medium text-white hover:opacity-92 cursor-pointer disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            Tam Yedek İndir
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[var(--border-hairline)] bg-white px-4 text-sm font-medium text-[var(--ink-primary)] hover:bg-[#F3F1EC] cursor-pointer disabled:opacity-50"
          >
            <Upload className="h-4 w-4" />
            Yedekten Geri Yükle
          </button>
        </div>
      </section>

      {/* Başlangıç Kataloğu ve Sıfırlama */}
      <section className="rounded-xl border border-[var(--border-hairline)] bg-white p-5 flex flex-col gap-4">
        <div>
          <h2 className="text-sm font-medium text-[var(--ink-primary)]">
            Örnek Başlangıç Kataloğu ve Veri Temizleme
          </h2>
          <p className="mt-1 text-xs text-[var(--ink-muted)]">
            Şu anda dolabınızda <strong className="tabular-nums">{seedCount}</strong> örnek katalog parçası bulunuyor.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => void reloadSeedItems()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[var(--border-hairline)] bg-white px-4 text-sm font-medium text-[var(--ink-primary)] hover:bg-[#F3F1EC] cursor-pointer disabled:opacity-50"
          >
            <RotateCcw className="h-4 w-4" />
            12 Parçalık Kataloğu Yükle
          </button>

          {seedCount > 0 && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void removeSeedItems()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[var(--border-hairline)] bg-white px-4 text-sm font-medium text-[var(--ink-secondary)] hover:bg-[#F3F1EC] cursor-pointer disabled:opacity-50"
            >
              Örnek Parçaları Kaldır
            </button>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={() => setConfirmResetOpen(true)}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg px-3.5 text-sm font-medium text-[#9B2C2C] hover:bg-[#FDF2F2] cursor-pointer disabled:opacity-50"
          >
            <Trash2 className="h-4 w-4" />
            Tüm Verileri Temizle
          </button>
        </div>
      </section>

      {/* Faz 4 Bilgilendirmesi */}
      <section className="rounded-xl border border-dashed border-[var(--border-hairline)] bg-[var(--bg-canvas-editorial)] p-5">
        <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-[var(--ink-muted)]">
          Faz 4 Yol Haritası
        </p>
        <h2 className="mt-1 font-editorial text-lg text-[var(--ink-primary)]">
          Kişisel Stil &amp; Vücut Profili
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-[var(--ink-secondary)]">
          Yaş aralığı, boy, kilo, beden, tercih edilen/kaçınılan kalıp ve renkler ile haftalık yaşam dağılımı Faz 4&apos;te açılacaktır.
        </p>
      </section>

      {/* Yedek İçe Aktarma Onay Diyaloğu */}
      <EditorialDialog
        open={Boolean(pendingManifest)}
        title="Yedeği Geri Yükle"
        subtitle={pendingFile?.name}
        onClose={() => {
          setPendingFile(null);
          setPendingManifest(null);
        }}
        maxWidthClass="max-w-lg"
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setPendingFile(null);
                setPendingManifest(null);
              }}
              className="inline-flex min-h-[44px] items-center rounded-lg px-4 text-sm font-medium text-[var(--ink-secondary)] hover:bg-[#F3F1EC] cursor-pointer"
            >
              İptal
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleConfirmImport()}
              className="inline-flex min-h-[44px] items-center rounded-lg bg-[var(--accent-primary)] px-5 text-sm font-medium text-white hover:opacity-92 cursor-pointer disabled:opacity-50"
            >
              {busy ? 'Yükleniyor...' : importMode === 'replace' ? 'Temiz Geri Yükle' : 'Birleştirerek Yükle'}
            </button>
          </div>
        }
      >
        {pendingManifest && (
          <div className="flex flex-col gap-4 text-sm">
            <p className="text-[var(--ink-secondary)]">
              Arşiv doğrulandı. Tarih:{' '}
              <strong className="text-[var(--ink-primary)]">
                {new Date(pendingManifest.exportedAt).toLocaleString('tr-TR')}
              </strong>
            </p>
            <dl className="grid grid-cols-3 gap-3 rounded-lg bg-[var(--bg-canvas-editorial)] p-3.5 text-center tabular-nums">
              <div>
                <dt className="text-[11px] text-[var(--ink-muted)]">Parça</dt>
                <dd className="text-lg font-medium">{pendingManifest.counts.garments}</dd>
              </div>
              <div>
                <dt className="text-[11px] text-[var(--ink-muted)]">Görsel</dt>
                <dd className="text-lg font-medium">{pendingManifest.counts.blobs}</dd>
              </div>
              <div>
                <dt className="text-[11px] text-[var(--ink-muted)]">Boyut</dt>
                <dd className="text-lg font-medium">{formatBytes(pendingManifest.totalBlobBytes)}</dd>
              </div>
            </dl>

            <fieldset className="flex flex-col gap-2">
              <legend className="text-xs font-medium text-[var(--ink-secondary)] mb-1">
                Geri yükleme yöntemi
              </legend>
              <label className="flex items-start gap-2.5 rounded-lg border border-[var(--border-hairline)] p-3 cursor-pointer">
                <input
                  type="radio"
                  name="importMode"
                  checked={importMode === 'replace'}
                  onChange={() => setImportMode('replace')}
                  className="mt-1"
                />
                <span>
                  <strong className="block text-sm text-[var(--ink-primary)]">Temiz geri yükle</strong>
                  <span className="text-xs text-[var(--ink-muted)]">
                    Mevcut yerel verileri siler ve yalnızca yedekteki kayıtları yükler.
                  </span>
                </span>
              </label>
              <label className="flex items-start gap-2.5 rounded-lg border border-[var(--border-hairline)] p-3 cursor-pointer">
                <input
                  type="radio"
                  name="importMode"
                  checked={importMode === 'merge'}
                  onChange={() => setImportMode('merge')}
                  className="mt-1"
                />
                <span>
                  <strong className="block text-sm text-[var(--ink-primary)]">Mevcut verilerle birleştir</strong>
                  <span className="text-xs text-[var(--ink-muted)]">
                    Mevcut parçalarınızı koruyarak yedekteki parçaları ekler/günceller.
                  </span>
                </span>
              </label>
            </fieldset>
          </div>
        )}
      </EditorialDialog>

      {/* Tüm Verileri Temizle Onay Diyaloğu */}
      <EditorialDialog
        open={confirmResetOpen}
        title="Tüm yerel verileri temizle?"
        subtitle="Bu işlem IndexedDB içindeki tüm kıyafetleri ve fotoğrafları siler."
        onClose={() => setConfirmResetOpen(false)}
        maxWidthClass="max-w-md"
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              autoFocus
              onClick={() => setConfirmResetOpen(false)}
              className="inline-flex min-h-[44px] items-center rounded-lg border border-[var(--border-hairline)] bg-white px-4 text-sm font-medium text-[var(--ink-primary)] hover:bg-[#F3F1EC] cursor-pointer"
            >
              İptal
            </button>
            <button
              type="button"
              onClick={async () => {
                setConfirmResetOpen(false);
                await resetAllData();
              }}
              className="inline-flex min-h-[44px] items-center rounded-lg bg-[#9B2C2C] px-4 text-sm font-medium text-white hover:opacity-90 cursor-pointer"
            >
              Hepsini Temizle
            </button>
          </div>
        }
      >
        <p className="text-sm text-[var(--ink-secondary)]">
          Devam etmeden önce <strong>Tam Yedek İndir</strong> ile `.dolabim.zip` dosyanızı kaydettiğinizden emin olun.
        </p>
      </EditorialDialog>
    </div>
  );
};
