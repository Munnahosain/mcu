import { useCallback, useEffect, useState } from 'react';
import { Moon, PanelRightClose, PanelRightOpen, Sun } from 'lucide-react';
import { ApiProvidersView } from './components/ApiProvidersView';
import { GenerationWorkspace } from './components/GenerationWorkspace';
import { MetadataView } from './components/MetadataView';
import { SettingsView } from './components/SettingsView';
import {
  ApiVaultIcon,
  McuBrandIcon,
  MetadataTemplatesIcon,
  MotionStudioIcon,
  SettingsGearIcon,
} from './components/ui/TwoToneIcons';
import { apiRequest } from './lib/api';
import type {
  GenerationJob,
  ProviderSlug,
  ProviderSummary,
  UserPublic,
  VideoRecord,
} from './types/studio';

type NavTab = 'generate' | 'metadata' | 'providers' | 'settings';

const TOP_BAR_TABS: Array<{
  id: NavTab;
  label: string;
  Icon: typeof MotionStudioIcon;
}> = [
  { id: 'generate', label: 'Studio', Icon: MotionStudioIcon },
  { id: 'metadata', label: 'Metadata', Icon: MetadataTemplatesIcon },
  { id: 'providers', label: 'API Vault', Icon: ApiVaultIcon },
  { id: 'settings', label: 'Settings', Icon: SettingsGearIcon },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('generate');
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [darkMode, setDarkMode] = useState(true);

  useEffect(() => {
    const syncTheme = () => setDarkMode(!document.documentElement.classList.contains('light'));
    syncTheme();
    const observer = new MutationObserver(syncTheme);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  const [persistentVaultKey, setPersistentVaultKey] = useState(false);
  const [user, setUser] = useState<UserPublic | null>(null);

  const [providers, setProviders] = useState<ProviderSummary[]>([]);
  const [defaultProviderSlug, setDefaultProviderSlug] = useState<ProviderSlug>('gemini_code');
  const [autoFailover, setAutoFailover] = useState(true);
  const [jobs, setJobs] = useState<GenerationJob[]>([]);
  const [videos, setVideos] = useState<VideoRecord[]>([]);
  const [metadataVideoId, setMetadataVideoId] = useState<string | null>(null);
  const [preset, setPreset] = useState<{
    mode?: GenerationJob['mode'];
    prompt?: string;
    negativePrompt?: string;
    providerSlug?: ProviderSlug;
    modelId?: string;
    settings?: Partial<GenerationJob['settings']>;
  } | null>(null);
  const [bootLoading, setBootLoading] = useState(true);

  const refreshAuthAndCatalog = useCallback(async () => {
    try {
      const [authStatus, provRes] = await Promise.all([
        apiRequest<{
          persistentVaultKey: boolean;
          user: UserPublic | null;
        }>('/api/auth/status'),
        apiRequest<{
          providers: ProviderSummary[];
          defaultProviderSlug: ProviderSlug;
          autoFailover?: boolean;
        }>('/api/providers'),
      ]);

      setPersistentVaultKey(authStatus.persistentVaultKey);
      setUser(authStatus.user);
      setProviders(provRes.providers);
      setDefaultProviderSlug(provRes.defaultProviderSlug);
      if (typeof provRes.autoFailover === 'boolean') {
        setAutoFailover(provRes.autoFailover);
      }
    } finally {
      setBootLoading(false);
    }
  }, []);

  const refreshUserWorkspace = useCallback(async () => {
    try {
      const [jobsRes, libRes] = await Promise.all([
        apiRequest<{ jobs: GenerationJob[] }>('/api/jobs'),
        apiRequest<{ videos: VideoRecord[] }>('/api/videos'),
      ]);
      setJobs(jobsRes.jobs);
      setVideos(libRes.videos);
    } catch {
      // Handled gracefully
    }
  }, []);

  useEffect(() => {
    void refreshAuthAndCatalog();
    void refreshUserWorkspace();
  }, [refreshAuthAndCatalog, refreshUserWorkspace]);

  useEffect(() => {
    const hasActive = jobs.some(
      (j) =>
        j.status === 'queued' ||
        j.status === 'submitting' ||
        j.status === 'processing' ||
        j.status === 'downloading'
    );
    if (!hasActive) return;

    const timer = setInterval(() => {
      void refreshUserWorkspace();
    }, 3500);
    return () => clearInterval(timer);
  }, [jobs, refreshUserWorkspace]);

  function handleVideoUpdated(updated: VideoRecord) {
    setVideos((prev) => prev.map((v) => (v.id === updated.id ? updated : v)));
  }

  return (
    <div className={`video-generator-root ${darkMode ? 'dark' : ''} h-full min-h-0 w-full overflow-hidden flex flex-col bg-[var(--surface)] text-[var(--on-surface)]`}>
      {/* SINGLE CLEAN TOP BAR (52px fixed) */}
      <header className="h-[52px] shrink-0 border-b border-[var(--outline-variant)] bg-[var(--surface-container-low)] px-4 flex items-center justify-between gap-4 z-30">
        <button
          type="button"
          onClick={() => setActiveTab('generate')}
          className="flex items-center gap-2.5 shrink-0"
        >
          <McuBrandIcon size={26} />
          <span className="font-display text-sm font-semibold tracking-tight text-[var(--on-surface)] whitespace-nowrap">
            MCU Studio
          </span>
        </button>

        <nav className="flex items-center gap-1 sm:gap-1.5 overflow-x-auto">
          {TOP_BAR_TABS.map((item) => {
            const Icon = item.Icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                title={item.label}
                aria-label={item.label}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-[8px] text-xs font-medium transition-colors duration-120 whitespace-nowrap border ${
                  active
                    ? 'bg-[var(--surface-container-highest)] border-[var(--primary)]/50 text-[var(--on-surface)] font-semibold'
                    : 'border-transparent text-[var(--on-surface-variant)] hover:text-[var(--on-surface)] hover:bg-[var(--surface-container-high)]'
                }`}
              >
                <Icon size={20} />
                <span className="hidden sm:inline">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setDarkMode((d) => !d)}
            className="p-1.5 rounded-[8px] border border-[var(--outline-variant)] bg-[var(--surface-container)] hover:bg-[var(--surface-container-high)] text-[var(--on-surface-variant)] hover:text-[var(--on-surface)] transition-colors duration-120"
            title={darkMode ? 'Light mode' : 'Dark mode'}
            aria-label="Toggle color theme"
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          {activeTab === 'generate' && (
            <button
              type="button"
              onClick={() => setInspectorOpen((o) => !o)}
              className="inline-flex items-center justify-center p-1.5 rounded-[8px] border border-[var(--outline-variant)] bg-[var(--surface-container)] hover:bg-[var(--surface-container-high)] text-[var(--on-surface-variant)] hover:text-[var(--on-surface)] transition-colors duration-120"
              title={inspectorOpen ? 'Hide Inspector' : 'Show Inspector'}
              aria-label="Toggle inspector"
            >
              {inspectorOpen ? (
                <PanelRightClose className="w-4 h-4" />
              ) : (
                <PanelRightOpen className="w-4 h-4" />
              )}
            </button>
          )}
        </div>
      </header>

      {/* FULL-WIDTH STUDIO WORKSPACE */}
      <main className="flex-1 min-w-0 min-h-0 flex bg-[var(--surface-container-lowest)]">
        {bootLoading ? (
          <div className="flex-1 flex items-center justify-center text-xs font-mono text-[var(--on-surface-variant)]">
            Loading MCU Studio...
          </div>
        ) : activeTab === 'generate' ? (
          <GenerationWorkspace
            providers={providers}
            defaultProviderSlug={defaultProviderSlug}
            user={user}
            jobs={jobs}
            videos={videos}
            preset={preset}
            inspectorOpen={inspectorOpen}
            onJobsSubmitted={(newJobs, remainingCredits) => {
              setJobs((prev) => [...newJobs, ...prev]);
              if (user) {
                setUser({ ...user, credits: remainingCredits });
              }
            }}
            onProceduralVideoCompleted={(video, completedJob, remainingCredits) => {
              setVideos((prev) => [video, ...prev]);
              setJobs((prev) => [completedJob, ...prev.filter((j) => j.id !== completedJob.id)]);
              if (user) {
                setUser({ ...user, credits: remainingCredits });
              }
            }}
            onVideoUpdated={handleVideoUpdated}
            onOpenMetadata={(videoId) => {
              setMetadataVideoId(videoId);
              setActiveTab('metadata');
            }}
            onNavigateApiProviders={() => setActiveTab('providers')}
          />
        ) : (
          <div className="flex-1 overflow-y-auto p-5 lg:p-6">
            <div className="max-w-[1320px] mx-auto">
              {activeTab === 'metadata' && (
                <MetadataView
                  videos={videos}
                  selectedVideoId={metadataVideoId}
                  onSelectVideo={setMetadataVideoId}
                  onVideoUpdated={handleVideoUpdated}
                />
              )}

              {activeTab === 'providers' && (
                <ApiProvidersView
                  providers={providers}
                  defaultProviderSlug={defaultProviderSlug}
                  autoFailover={autoFailover}
                  persistentVaultKey={persistentVaultKey}
                  onProvidersUpdated={(nextProviders, nextDefault, nextAutoFailover) => {
                    setProviders(nextProviders);
                    if (nextDefault) setDefaultProviderSlug(nextDefault);
                    if (typeof nextAutoFailover === 'boolean') setAutoFailover(nextAutoFailover);
                  }}
                />
              )}

              {activeTab === 'settings' && (
                <SettingsView providers={providers} videos={videos} />
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
