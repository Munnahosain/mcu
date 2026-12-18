"use client";

import { useState, useMemo, useEffect } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon, DownloadCloud, Heart, Sparkles, Tag, Plus, X, Globe, Image as ImageIcon, Search, Copy, Check, ClipboardCopy } from "@/components/ui/icon-compat";
import { motion, AnimatePresence } from "framer-motion";
import { getAllEvents, CalendarEvent, EventCategory } from "@/data/events2026";
import { getActiveProvider, getProviderModels, syncProviderKeys } from "@/lib/ai-settings";
import Link from "next/link";

interface GeneratedIdeaData {
  uploader_insight?: {
    orientation?: string;
    content_style?: string;
    advice?: string;
  };
  stock_ideas?: string[];
  keywords?: string[];
  prompts?: string[];
  captions?: string[];
}

interface CustomEventForm {
  title: string;
  date: string;
  category: EventCategory;
  country: string;
}

export default function EventCalendarPage() {
  const [currentDate, setCurrentDate] = useState(new Date(2026, 2, 1)); // Default for SSR
  const [selectedDate, setSelectedDate] = useState<Date | null>(null); // Start null to show all events in the month by default 
  
  // Filters
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [selectedCountry, setSelectedCountry] = useState<string>("All");
  const [searchQuery, setSearchQuery] = useState<string>("");

  // User Data
  const [favorites, setFavorites] = useState<string[]>([]);
  const [customEvents, setCustomEvents] = useState<CalendarEvent[]>([]);
  
  // Modals
  const [ideaModalOpen, setIdeaModalOpen] = useState(false);
  const [activeEventForIdea, setActiveEventForIdea] = useState<CalendarEvent | null>(null);
  const [isGeneratingIdea, setIsGeneratingIdea] = useState(false);
  const [generatedIdeaData, setGeneratedIdeaData] = useState<GeneratedIdeaData | null>(null);
  const [ideaError, setIdeaError] = useState("");
  const [ideaProvider, setIdeaProvider] = useState("Groq");
  const [copiedItem, setCopiedItem] = useState("");
  const [copyFeedback, setCopyFeedback] = useState("");

  const [addCustomModalOpen, setAddCustomModalOpen] = useState(false);
  const [newCustomEvent, setNewCustomEvent] = useState<CustomEventForm>({ title: '', date: '', category: 'Custom', country: 'Global' });

  const currentMonth = currentDate.getMonth();
  const currentYear = currentDate.getFullYear();

  const copyPlannerText = async (text: string, item: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedItem(item);
      setCopyFeedback(item === "all" ? "Planner content copied." : "Copied to clipboard.");
      window.setTimeout(() => setCopiedItem((current) => current === item ? "" : current), 1800);
      window.setTimeout(() => setCopyFeedback(""), 2500);
    } catch (error) {
      console.error("[Event Planner] Clipboard copy failed:", error);
      setCopiedItem("");
      setCopyFeedback("Could not copy. Check clipboard permissions and try again.");
    }
  };

  const getPlannerCopyText = (data: GeneratedIdeaData) => {
    const sections = [
      ["UPLOADER INSIGHT", [
        data.uploader_insight?.orientation ? `Orientation: ${data.uploader_insight.orientation}` : "",
        data.uploader_insight?.content_style ? `Content style: ${data.uploader_insight.content_style}` : "",
        data.uploader_insight?.advice || "",
      ].filter(Boolean).join("\n")],
      ["STOCK IMAGE CONCEPTS", (data.stock_ideas || []).map((idea, index) => `${index + 1}. ${idea}`).join("\n")],
      ["KEYWORDS", (data.keywords || []).join(", ")],
      ["AI GENERATION PROMPTS", (data.prompts || []).map((prompt, index) => `${index + 1}. ${prompt}`).join("\n\n")],
      ["SOCIAL MEDIA CAPTIONS", (data.captions || []).map((caption, index) => `${index + 1}. ${caption}`).join("\n\n")],
    ];
    return sections.filter(([, content]) => content).map(([title, content]) => `${title}\n${content}`).join("\n\n");
  };
  
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const fullMonths = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const daysOfWeek = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];
  const categories = ["All", "Global Holidays", "Marketing Events", "Social Media Days", "Stock Content Ideas", "Religious Events", "Custom"];

  useEffect(() => {
     // Dynamically set to real current month/year
     const today = new Date();
     setCurrentDate(new Date(today.getFullYear(), today.getMonth(), 1));
     
     const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
     setNewCustomEvent((prev) => ({ ...prev, date: todayStr }));

     const favs = localStorage.getItem('event_favorites');
     if (favs) setFavorites(JSON.parse(favs));
     const custom = localStorage.getItem('event_custom');
     if (custom) setCustomEvents(JSON.parse(custom));
  }, []);

  const toggleFavorite = (id: string, e: React.MouseEvent) => {
      e.stopPropagation();
      setFavorites(prev => {
          const newFavs = prev.includes(id) ? prev.filter(f => f !== id) : [...prev, id];
          localStorage.setItem('event_favorites', JSON.stringify(newFavs));
          return newFavs;
      });
  };

  const handleAddCustomEvent = () => {
      if (!newCustomEvent.title || !newCustomEvent.date) return;
      
      const newEvent: CalendarEvent = {
          id: `custom-${crypto.randomUUID()}`,
          ...newCustomEvent,
          isCustom: true
      };
      
      setCustomEvents(prev => {
          const updated = [...prev, newEvent];
          localStorage.setItem('event_custom', JSON.stringify(updated));
          return updated;
      });
      setAddCustomModalOpen(false);
      setNewCustomEvent({ 
          title: '', 
          date: `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}-${String(new Date().getDate()).padStart(2, '0')}`, 
          category: 'Custom', 
          country: 'Global' 
      });
  };

  const totalEvents = useMemo(() => {
     return [...getAllEvents(currentYear), ...customEvents];
  }, [currentYear, customEvents]);

  const uniqueCountries = useMemo(() => {
      const set = new Set(totalEvents.map(e => e.country).filter(Boolean) as string[]);
      return ["All", ...Array.from(set)];
  }, [totalEvents]);

  const getDaysInMonth = (year: number, month: number) => new Date(year, month + 1, 0).getDate();
  const getFirstDayOfMonth = (year: number, month: number) => new Date(year, month, 1).getDay();

  const handlePrevMonth = () => {
    setCurrentDate(new Date(currentYear, currentMonth - 1, 1));
    setSelectedDate(null);
  };
  const handleNextMonth = () => {
    setCurrentDate(new Date(currentYear, currentMonth + 1, 1));
    setSelectedDate(null);
  };
  // Calendar Engine mappings
  const daysInCurrentMonth = getDaysInMonth(currentYear, currentMonth);
  const firstDayIndex = getFirstDayOfMonth(currentYear, currentMonth);
  const daysInPrevMonth = getDaysInMonth(currentYear, currentMonth - 1);

  const calendarCells = [];
  for (let i = firstDayIndex - 1; i >= 0; i--) {
    calendarCells.push({ date: new Date(currentYear, currentMonth - 1, daysInPrevMonth - i), isCurrentMonth: false });
  }
  for (let i = 1; i <= daysInCurrentMonth; i++) {
    calendarCells.push({ date: new Date(currentYear, currentMonth, i), isCurrentMonth: true });
  }
  const totalCalendarCells = Math.ceil((firstDayIndex + daysInCurrentMonth) / 7) * 7;
  const remainingCells = totalCalendarCells - calendarCells.length;
  for (let i = 1; i <= remainingCells; i++) {
    calendarCells.push({ date: new Date(currentYear, currentMonth + 1, i), isCurrentMonth: false });
  }

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    totalEvents.forEach(event => {
       if (selectedCategory !== "All" && event.category !== selectedCategory) return;
       if (selectedCountry !== "All" && event.country !== selectedCountry) return;
       if (searchQuery && !event.title.toLowerCase().includes(searchQuery.toLowerCase()) && !event.category.toLowerCase().includes(searchQuery.toLowerCase())) return;

       const list = map.get(event.date) || [];
       list.push(event);
       map.set(event.date, list);
    });
    return map;
  }, [selectedCategory, selectedCountry, searchQuery, totalEvents]);

  const getDateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

  const displayedEvents = useMemo(() => {
    const filtered = totalEvents.filter(e => {
        if (selectedCategory !== "All" && e.category !== selectedCategory) return false;
        if (selectedCountry !== "All" && e.country !== selectedCountry) return false;
        if (searchQuery && !e.title.toLowerCase().includes(searchQuery.toLowerCase()) && !e.category.toLowerCase().includes(searchQuery.toLowerCase())) return false;
        
        const eDate = new Date(e.date);
        
        // Always constrain to the viewed month/year in right panel
        if (eDate.getMonth() !== currentMonth || eDate.getFullYear() !== currentYear) return false;

        // If a specific date is selected in the grid, only show that day
        if (selectedDate && (eDate.getDate() !== selectedDate.getDate() || eDate.getMonth() !== selectedDate.getMonth())) {
            return false;
        }
        
        return true;
    });

    return [...filtered].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  }, [currentMonth, currentYear, selectedDate, selectedCategory, selectedCountry, searchQuery, totalEvents]);

  const totalMonthEventsCount = useMemo(() => {
      let count = 0;
      totalEvents.forEach(e => {
          const eDate = new Date(e.date);
          if (eDate.getMonth() === currentMonth && eDate.getFullYear() === currentYear 
              && (selectedCategory === "All" || e.category === selectedCategory)
              && (selectedCountry === "All" || e.country === selectedCountry)
              && (!searchQuery || e.title.toLowerCase().includes(searchQuery.toLowerCase()) || e.category.toLowerCase().includes(searchQuery.toLowerCase()))) {
             count++;
          }
      });
      return count;
  }, [currentMonth, currentYear, selectedCategory, selectedCountry, searchQuery, totalEvents]);

  const startIdeaGeneration = async (event: CalendarEvent) => {
      const activeProvider = getActiveProvider();
      setActiveEventForIdea(event);
      setIdeaModalOpen(true);
      setGeneratedIdeaData(null);
      setIdeaError("");
      setIdeaProvider(activeProvider);
      setIsGeneratingIdea(true);

      try {
         await syncProviderKeys();
         const activeModel = getProviderModels()[activeProvider] || '';

         const response = await fetch('/api/generate-event-ideas', {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ 
                eventTitle: event.title,
                eventCategory: event.category,
                eventDate: event.date,
                provider: activeProvider,
                model: activeModel
            })
         });

         const data = await response.json() as { success?: boolean; data?: GeneratedIdeaData; error?: string };
         if (!response.ok || !data.success || !data.data) {
           throw new Error(data.error || `Unable to generate event ideas (HTTP ${response.status}).`);
         }

         setGeneratedIdeaData(data.data);
         window.dispatchEvent(new CustomEvent('mcustock:credits-updated'));
      } catch (err: unknown) {
         console.error(err);
         setIdeaError(err instanceof Error ? err.message : 'Failed to generate event ideas');
      } finally {
         setIsGeneratingIdea(false);
      }
  };

  const exportCSV = () => {
    if (!totalEvents.length) return;
    const esc = (value: string) => `"${(value||'').replace(/"/g, '""')}"`;
    const lines = [
        "Date,Event Title,Category,Country,Favorite,IsCustom",
        ...totalEvents.map((e) => [
            esc(e.date), esc(e.title), esc(e.category), esc(e.country||''), 
            favorites.includes(e.id) ? 'Yes' : 'No', 
            e.isCustom ? 'Yes' : 'No'
        ].join(","))
    ];

    try {
      const csvContent = lines.join("\r\n");
      const fileName = `mcustock_events_calendar_${currentYear}.csv`;
      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (e) {
      console.error(e);
      alert("CSV download failed. Please try again.");
    }
  };

  return (
    <div className="event-planner-page dashboard-liquid-page min-h-full w-full px-3 pb-5 pt-3 font-sans sm:px-5 sm:pb-6 sm:pt-4">
      <div className="mx-auto flex w-full max-w-[1540px] flex-col gap-3">
        <header className="event-planner-toolbar flex min-h-10 items-center justify-between gap-3 border-b border-gray-200/80 pb-3 dark:border-white/10">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300"><CalendarIcon className="h-4 w-4" /></span>
            <span className="text-sm font-semibold text-gray-900 dark:text-white">Events</span>
            <span className="rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 font-mono text-[12px] font-semibold text-emerald-800 dark:border-emerald-400/20 dark:bg-emerald-400/10 dark:text-emerald-200">{currentYear}</span>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button onClick={exportCSV} title="Download event calendar CSV" aria-label="Download event calendar CSV" className="dashboard-liquid-ghost flex h-9 w-9 items-center justify-center rounded-lg"><DownloadCloud className="h-4 w-4" /></button>
            <button onClick={() => setAddCustomModalOpen(true)} className="event-add-button liquid-button-primary flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-bold"><Plus className="h-4 w-4" /><span className="hidden sm:inline">Add Event</span></button>
          </div>
        </header>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1 text-[13px]">
          <span className="font-bold uppercase tracking-[0.15em] text-emerald-700 dark:text-emerald-300">AI Event Planner</span>
          <span className="font-mono text-gray-500 dark:text-gray-400">{totalMonthEventsCount} events · {fullMonths[currentMonth]} {currentYear}</span>
          {selectedDate ? <button onClick={() => setSelectedDate(null)} className="text-emerald-700 underline decoration-emerald-300 underline-offset-2 dark:text-emerald-300">Clear day filter</button> : null}
        </div>

        <div className="event-planner-layout grid min-w-0 grid-cols-1 gap-3 min-[760px]:grid-cols-[minmax(0,1fr)_196px] xl:grid-cols-[minmax(0,1fr)_280px]">
          <section className="event-calendar-surface min-w-0 rounded-xl border border-emerald-900/10 p-3 sm:p-4 dark:border-white/10" aria-labelledby="event-calendar-title">
            <div className="mb-3 flex items-center justify-between gap-3 sm:mb-4">
              <div className="min-w-0">
                <h1 id="event-calendar-title" className="truncate text-lg font-semibold tracking-tight text-gray-900 dark:text-white sm:text-xl">Event Calendar {currentYear}</h1>
                <p className="mt-0.5 hidden text-[13px] text-gray-500 dark:text-gray-400 sm:block">Seasonal launches, global holidays, and marketing moments.</p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button onClick={handlePrevMonth} aria-label="Previous month" className="dashboard-liquid-ghost flex h-8 w-8 items-center justify-center rounded-lg"><ChevronLeft className="h-4 w-4" /></button>
                <span className="min-w-[108px] text-center text-xs font-semibold text-gray-800 dark:text-gray-200 sm:min-w-[132px] sm:text-sm">{fullMonths[currentMonth]} {currentYear}</span>
                <button onClick={handleNextMonth} aria-label="Next month" className="dashboard-liquid-ghost flex h-8 w-8 items-center justify-center rounded-lg"><ChevronRight className="h-4 w-4" /></button>
              </div>
            </div>

            <div className="event-calendar-board rounded-xl border border-emerald-900/10 p-2 sm:p-3 dark:border-white/10">
              <div className="mb-1.5 grid grid-cols-7 gap-1 sm:mb-2 sm:gap-1.5">
                {daysOfWeek.map(day => <div key={day} className="py-1 text-center text-[12px] font-semibold tracking-wide text-gray-500 sm:text-[12px]">{day}</div>)}
              </div>
              <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
                {calendarCells.map((cell, i) => {
                  const dayKey = getDateKey(cell.date);
                  const dayEvents = eventsByDate.get(dayKey) || [];
                  const isSelected = Boolean(selectedDate && getDateKey(cell.date) === getDateKey(selectedDate));
                  const isCurrentMonth = cell.isCurrentMonth;
                  return (
                    <button
                      key={dayKey + i}
                      type="button"
                      onClick={() => {
                        if (!isCurrentMonth) setCurrentDate(new Date(cell.date.getFullYear(), cell.date.getMonth(), 1));
                        setSelectedDate(isSelected ? null : cell.date);
                      }}
                      aria-label={`${fullMonths[cell.date.getMonth()]} ${cell.date.getDate()}, ${cell.date.getFullYear()}${dayEvents.length ? `, ${dayEvents.length} events: ${dayEvents.map(event => event.title).join(', ')}` : ''}`}
                      aria-pressed={isSelected}
                      data-has-events={dayEvents.length > 0 ? "true" : undefined}
                      data-selected={isSelected ? "true" : undefined}
                      className={`event-date-cell flex min-h-[56px] min-w-0 flex-col items-start rounded-lg border p-1.5 text-left transition-colors sm:min-h-[72px] sm:p-2 ${isCurrentMonth ? 'text-gray-800 dark:text-gray-100' : 'text-gray-400 dark:text-gray-600'}`}
                    >
                      <span className="flex w-full items-center justify-between gap-1 text-[12px] font-medium sm:text-[13px]">
                        {cell.date.getDate()}
                        {dayEvents.length ? <span className="event-date-count">{dayEvents.length}</span> : null}
                      </span>
                      {dayEvents.length ? <span className="mt-1.5 hidden w-full space-y-1 sm:block">{dayEvents.slice(0, 2).map(event => <span key={event.id} className="event-date-title block truncate text-[12px] leading-tight">{event.title}</span>)}</span> : null}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          <aside className="event-upcoming-panel flex min-h-0 min-w-0 flex-col overflow-hidden rounded-xl border border-gray-200 bg-white/90 dark:border-white/10 dark:bg-[#151a18]" aria-label="Event filters and upcoming events">
            <div className="border-b border-gray-200 px-3 py-2.5 dark:border-white/10">
              <h2 className="text-xs font-semibold text-gray-900 dark:text-white">{fullMonths[currentMonth]} Events</h2>
              <p className="mt-0.5 font-mono text-[12px] text-gray-500 dark:text-gray-400">{selectedDate ? `${displayedEvents.length} on ${selectedDate.getDate()} ${months[selectedDate.getMonth()]}` : `${totalMonthEventsCount} this month`}</p>
            </div>

            <div className="space-y-2 border-b border-gray-200 p-3 dark:border-white/10">
              <label className="relative block">
                <span className="sr-only">Search events</span>
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
                <input type="text" placeholder="Search events..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="dashboard-liquid-input h-8 w-full rounded-md pl-8 pr-2 text-[12px] font-medium outline-none" />
              </label>
              <label className="block">
                <span className="sr-only">Filter by category</span>
                <select value={selectedCategory} onChange={(e) => setSelectedCategory(e.target.value)} className="dashboard-liquid-select h-8 w-full rounded-md px-2 text-[12px] font-medium outline-none">
                  {categories.map(category => <option key={category} value={category}>{category === 'All' ? 'All Categories' : category}</option>)}
                </select>
              </label>
              <label className="block">
                <span className="sr-only">Filter by region</span>
                <select value={selectedCountry} onChange={(e) => setSelectedCountry(e.target.value)} className="dashboard-liquid-select h-8 w-full rounded-md px-2 text-[12px] font-medium outline-none">
                  {uniqueCountries.map(country => <option key={country} value={country}>{country === 'All' ? 'All Regions' : country}</option>)}
                </select>
              </label>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-2.5 custom-scrollbar">
              <p className="mb-2 px-0.5 text-[12px] font-semibold text-gray-700 dark:text-gray-300">Upcoming in Month</p>
              {displayedEvents.length === 0 ? (
                <div className="flex flex-col items-center px-2 py-8 text-center text-gray-500">
                  <CalendarIcon className="mb-2 h-7 w-7 opacity-50" />
                  <p className="text-[13px] font-medium">No matching events</p>
                </div>
              ) : (
                <div className="space-y-1.5">
                  {displayedEvents.map(event => {
                    const eDate = new Date(event.date);
                    const isFav = favorites.includes(event.id);
                    const isEventSelected = Boolean(selectedDate && getDateKey(selectedDate) === event.date);
                    return (
                      <motion.article key={event.id} initial={false} className={`event-upcoming-row group flex items-center gap-2 rounded-lg border p-1.5 transition-colors ${isEventSelected ? 'border-emerald-500/50 bg-emerald-50 dark:bg-emerald-400/10' : 'border-gray-200/80 bg-gray-50/80 dark:border-white/10 dark:bg-white/[0.025]'}`}>
                        <button type="button" onClick={() => setSelectedDate(isEventSelected ? null : new Date(eDate.getFullYear(), eDate.getMonth(), eDate.getDate()))} className="flex min-h-9 w-8 shrink-0 flex-col items-center justify-center rounded-md border border-gray-200 bg-white text-gray-800 dark:border-white/10 dark:bg-black/20 dark:text-gray-100" aria-label={`Show events on ${months[eDate.getMonth()]} ${eDate.getDate()}`}>
                          <span className="text-[13px] font-semibold leading-none">{eDate.getDate()}</span><span className="mt-0.5 text-[7px] font-bold uppercase text-gray-500">{months[eDate.getMonth()]}</span>
                        </button>
                        <div className="min-w-0 flex-1">
                          <button type="button" onClick={() => setSelectedDate(new Date(eDate.getFullYear(), eDate.getMonth(), eDate.getDate()))} title={event.title} className="block w-full truncate text-left text-[12px] font-semibold leading-tight text-gray-800 dark:text-gray-100">{event.title}</button>
                          <span className="mt-0.5 block truncate text-[12px] text-emerald-700 dark:text-emerald-300">{event.category}</span>
                        </div>
                        <div className="flex shrink-0 items-center">
                          <button type="button" onClick={(e) => toggleFavorite(event.id, e)} title={isFav ? "Remove favorite" : "Add favorite"} aria-label={isFav ? `Remove ${event.title} from favorites` : `Favorite ${event.title}`} className={`dashboard-liquid-ghost flex h-7 w-7 items-center justify-center rounded-md ${isFav ? 'text-rose-500' : 'text-gray-400 opacity-70 hover:text-rose-500 group-hover:opacity-100'}`}><Heart className={`h-3.5 w-3.5 ${isFav ? 'fill-current' : ''}`} /></button>
                          <button type="button" onClick={() => startIdeaGeneration(event)} title="Generate content ideas" aria-label={`Generate ideas for ${event.title}`} className="dashboard-liquid-ghost flex h-7 w-7 items-center justify-center rounded-md text-emerald-700 dark:text-emerald-300"><Sparkles className="h-3.5 w-3.5" /></button>
                        </div>
                      </motion.article>
                    );
                  })}
                </div>
              )}
            </div>
            <button type="button" onClick={exportCSV} className="flex h-9 shrink-0 items-center justify-center gap-1.5 border-t border-gray-200 text-[12px] font-semibold text-gray-600 hover:bg-gray-50 dark:border-white/10 dark:text-gray-300 dark:hover:bg-white/5"><DownloadCloud className="h-3.5 w-3.5" /> Export calendar</button>
          </aside>
        </div>
      </div>

      {typeof document !== "undefined" ? createPortal(
        <>
          {/* IDEA GENERATOR MODAL */}
          <AnimatePresence>
         {ideaModalOpen && activeEventForIdea && (
             <div className="fixed inset-0 z-[100] flex items-center justify-center px-4">
                 <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => !isGeneratingIdea && setIdeaModalOpen(false)} className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
                 <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }} className="dashboard-liquid-panel relative flex max-h-[90dvh] w-full max-w-3xl flex-col overflow-hidden rounded-[24px] border border-gray-100 bg-white shadow-2xl dark:border-white/10 dark:bg-[#111]">
                     
                     <div className="flex items-start justify-between gap-4 border-b border-gray-200 px-5 py-4 dark:border-white/10 sm:px-7">
                         <div className="flex min-w-0 items-start gap-3">
                             <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                                 <Sparkles className="h-5 w-5" />
                             </div>
                             <div className="min-w-0">
                                 <p className="text-[12px] font-bold uppercase tracking-[0.16em] text-primary">Event strategy</p>
                                 <h3 className="mt-0.5 text-lg font-bold leading-tight text-gray-900 dark:text-white">AI Content Planner</h3>
                                 <p className="mt-1 truncate text-xs font-medium text-gray-500 dark:text-gray-400">{activeEventForIdea.title}</p>
                                 {generatedIdeaData ? (
                                   <div className="mt-2 flex flex-wrap gap-1.5">
                                     <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[12px] font-semibold text-gray-600 dark:bg-white/10 dark:text-gray-300">{activeEventForIdea.category}</span>
                                     <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[12px] font-semibold text-gray-600 dark:bg-white/10 dark:text-gray-300">{activeEventForIdea.date}</span>
                                   </div>
                                 ) : null}
                             </div>
                         </div>
                         <div className="flex shrink-0 items-center gap-2">
                           {generatedIdeaData ? (
                             <button
                               type="button"
                               onClick={() => void copyPlannerText(getPlannerCopyText(generatedIdeaData), "all")}
                               className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-2.5 py-2 text-xs font-semibold text-gray-600 transition hover:border-primary/40 hover:text-primary dark:border-white/10 dark:text-gray-300"
                             >
                               {copiedItem === "all" ? <Check className="h-3.5 w-3.5" /> : <ClipboardCopy className="h-3.5 w-3.5" />}
                               <span className="hidden sm:inline">{copiedItem === "all" ? "Copied" : "Copy all"}</span>
                             </button>
                           ) : null}
                           <button onClick={() => setIdeaModalOpen(false)} disabled={isGeneratingIdea} aria-label="Close content planner" className="rounded-lg p-2 text-gray-400 transition hover:bg-gray-100 hover:text-gray-700 disabled:opacity-50 dark:hover:bg-white/10 dark:hover:text-white">
                               <X className="h-5 w-5" />
                           </button>
                         </div>
                     </div>

                     <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 custom-scrollbar sm:px-7">
                     {isGeneratingIdea ? (
                         <div className="flex min-h-64 flex-col items-center justify-center">
                             <div className="mb-4 h-10 w-10 animate-spin rounded-full border-4 border-gray-200 border-t-primary" />
                             <p className="text-sm font-semibold text-gray-600 dark:text-gray-300">{ideaProvider} is analyzing the event...</p>
                         </div>
                     ) : ideaError ? (
                         <div className="rounded-2xl border border-red-500/20 bg-red-500/5 p-5 text-center">
                             <p role="alert" className="text-sm font-semibold text-red-600 dark:text-red-300">{ideaError}</p>
                             <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
                               Check the selected provider and saved key in Generator settings, then retry.
                             </p>
                             <div className="mt-4 flex flex-wrap justify-center gap-3">
                               <button
                                 type="button"
                                 onClick={() => activeEventForIdea && void startIdeaGeneration(activeEventForIdea)}
                                 className="liquid-button-primary rounded-xl px-4 py-2 text-sm font-bold"
                               >
                                 Retry
                               </button>
                               <Link
                                 href="/dashboard/generator"
                                 onClick={() => setIdeaModalOpen(false)}
                                 className="dashboard-liquid-ghost rounded-xl px-4 py-2 text-sm font-bold"
                               >
                                 Open Generator
                               </Link>
                             </div>
                         </div>
                     ) : generatedIdeaData ? (
                         <div className="space-y-5">
                             {copyFeedback ? (
                               <p aria-live="polite" className={`text-xs font-medium ${copiedItem ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-300"}`}>{copyFeedback}</p>
                             ) : null}
                             {generatedIdeaData.uploader_insight ? (
                               <section className="rounded-2xl border border-primary/15 bg-primary/[0.045] p-4 sm:p-5">
                                 <div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.12em] text-primary">
                                   <Globe className="h-4 w-4" /> Uploader insight
                                 </div>
                                 <div className="grid gap-3 sm:grid-cols-2">
                                   {generatedIdeaData.uploader_insight.orientation ? (
                                     <p className="text-sm text-gray-700 dark:text-gray-300"><span className="font-semibold text-gray-900 dark:text-white">Orientation</span><span className="mx-2 text-gray-300 dark:text-gray-600">/</span>{generatedIdeaData.uploader_insight.orientation}</p>
                                   ) : null}
                                   {generatedIdeaData.uploader_insight.content_style ? (
                                     <p className="text-sm text-gray-700 dark:text-gray-300"><span className="font-semibold text-gray-900 dark:text-white">Content style</span><span className="mx-2 text-gray-300 dark:text-gray-600">/</span>{generatedIdeaData.uploader_insight.content_style}</p>
                                   ) : null}
                                 </div>
                                 {generatedIdeaData.uploader_insight.advice ? (
                                   <p className="mt-3 border-l-2 border-primary/40 pl-3 text-sm leading-relaxed text-gray-600 dark:text-gray-400">{generatedIdeaData.uploader_insight.advice}</p>
                                 ) : null}
                               </section>
                             ) : null}

                             <div className="grid gap-5 md:grid-cols-2">
                               {(generatedIdeaData.stock_ideas?.length ?? 0) > 0 ? (
                                 <section className="min-w-0">
                                   <div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.12em] text-gray-500 dark:text-gray-400">
                                     <ImageIcon className="h-4 w-4 text-primary" /> Stock image concepts
                                   </div>
                                   <ol className="space-y-2.5">
                                     {generatedIdeaData.stock_ideas?.map((idea, index) => {
                                       const itemKey = `idea-${index}`;
                                       return (
                                         <li key={itemKey} className="group flex gap-3 rounded-xl border border-gray-200/80 bg-white p-3 dark:border-white/10 dark:bg-white/[0.035]">
                                           <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[13px] font-bold text-primary">{index + 1}</span>
                                           <p className="min-w-0 flex-1 text-sm leading-relaxed text-gray-700 dark:text-gray-300">{idea}</p>
                                           <button type="button" onClick={() => void copyPlannerText(idea, itemKey)} aria-label={`Copy concept ${index + 1}`} title="Copy concept" className="h-fit rounded-md p-1.5 text-gray-400 transition hover:bg-primary/10 hover:text-primary">
                                             {copiedItem === itemKey ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                                           </button>
                                         </li>
                                       );
                                     })}
                                   </ol>
                                 </section>
                               ) : null}
                               {(generatedIdeaData.keywords?.length ?? 0) > 0 ? (
                                 <section className="min-w-0">
                                   <div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.12em] text-gray-500 dark:text-gray-400">
                                     <Tag className="h-4 w-4 text-primary" /> High-value keywords
                                   </div>
                                   <div className="flex flex-wrap gap-2">
                                     {generatedIdeaData.keywords?.map((keyword, index) => {
                                       const itemKey = `keyword-${index}`;
                                       return (
                                         <button key={itemKey} type="button" onClick={() => void copyPlannerText(keyword, itemKey)} title={`Copy ${keyword}`} className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-1.5 text-left text-[13px] font-semibold text-gray-700 transition hover:border-primary/40 hover:text-primary dark:border-white/10 dark:bg-white/[0.04] dark:text-gray-300">
                                           <span className="break-words">{keyword}</span>
                                           {copiedItem === itemKey ? <Check className="h-3 w-3 shrink-0" /> : <Copy className="h-3 w-3 shrink-0 opacity-50" />}
                                         </button>
                                       );
                                     })}
                                   </div>
                                 </section>
                               ) : null}
                             </div>

                             {(generatedIdeaData.prompts?.length ?? 0) > 0 ? (
                               <section>
                                 <div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.12em] text-gray-500 dark:text-gray-400">
                                   <Sparkles className="h-4 w-4 text-primary" /> AI generation prompts
                                 </div>
                                 <div className="space-y-2.5">
                                   {generatedIdeaData.prompts?.map((prompt, index) => {
                                     const itemKey = `prompt-${index}`;
                                     return (
                                       <article key={itemKey} className="rounded-xl border border-gray-200 bg-gray-50 p-4 dark:border-white/10 dark:bg-white/[0.035]">
                                         <div className="mb-2 flex items-center justify-between gap-3">
                                           <span className="text-[12px] font-bold uppercase tracking-wider text-gray-400">Prompt {index + 1}</span>
                                           <button type="button" onClick={() => void copyPlannerText(prompt, itemKey)} className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-semibold text-gray-500 transition hover:bg-primary/10 hover:text-primary dark:text-gray-400">
                                             {copiedItem === itemKey ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                                             {copiedItem === itemKey ? "Copied" : "Copy"}
                                           </button>
                                         </div>
                                         <p className="text-sm leading-relaxed text-gray-700 dark:text-gray-300">{prompt}</p>
                                       </article>
                                     );
                                   })}
                                 </div>
                               </section>
                             ) : null}

                             {(generatedIdeaData.captions?.length ?? 0) > 0 ? (
                               <section>
                                 <div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.12em] text-gray-500 dark:text-gray-400">
                                   <Tag className="h-4 w-4 text-primary" /> Social media captions
                                 </div>
                                 <div className="space-y-2.5">
                                   {generatedIdeaData.captions?.map((caption, index) => {
                                     const itemKey = `caption-${index}`;
                                     return (
                                       <article key={itemKey} className="rounded-xl border border-emerald-200/80 bg-emerald-50/70 p-4 dark:border-emerald-500/15 dark:bg-emerald-500/[0.06]">
                                         <div className="mb-2 flex items-center justify-between gap-3">
                                           <span className="text-[12px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">Caption {index + 1}</span>
                                           <button type="button" onClick={() => void copyPlannerText(caption, itemKey)} className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-500/10 dark:text-emerald-400">
                                             {copiedItem === itemKey ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                                             {copiedItem === itemKey ? "Copied" : "Copy"}
                                           </button>
                                         </div>
                                         <p className="text-sm leading-relaxed text-gray-700 dark:text-gray-300">{caption}</p>
                                       </article>
                                     );
                                   })}
                                 </div>
                               </section>
                             ) : null}
                         </div>
                     ) : null}
                     </div>

                     {!isGeneratingIdea && (
                         <div className="border-t border-gray-200 px-5 py-3 dark:border-white/10 sm:px-7">
                         <button onClick={() => setIdeaModalOpen(false)} className="dashboard-liquid-ghost w-full rounded-xl py-3 text-sm font-bold">
                            Close Planner
                         </button>
                         </div>
                     )}
                 </motion.div>
             </div>
         )}
      </AnimatePresence>

          {/* ADD CUSTOM EVENT MODAL */}
          <AnimatePresence>
         {addCustomModalOpen && (
             <div className="fixed inset-0 z-[100] flex items-center justify-center px-4">
                 <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setAddCustomModalOpen(false)} className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
                 <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }} className="dashboard-liquid-panel relative w-full max-w-sm bg-white dark:bg-[#111] rounded-[24px] shadow-2xl border border-gray-100 dark:border-white/10 p-6 sm:p-8">
                     <h3 className="font-bold text-xl text-gray-900 dark:text-white mb-6">Add Custom Event</h3>
                     <div className="space-y-4 mb-6">
                         <div>
                             <label className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2 block">Event Title</label>
                             <input type="text" value={newCustomEvent.title} onChange={e=>setNewCustomEvent({...newCustomEvent, title: e.target.value})} className="dashboard-liquid-input w-full rounded-xl px-4 py-3 text-sm font-semibold outline-none" placeholder="E.g. Brand Anniversary" />
                         </div>
                         <div>
                             <label className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2 block">Date</label>
                             <input type="date" value={newCustomEvent.date} onChange={e=>setNewCustomEvent({...newCustomEvent, date: e.target.value})} className="dashboard-liquid-input w-full rounded-xl px-4 py-3 text-sm font-semibold outline-none" />
                         </div>
                         <div>
                             <label className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2 block">Category</label>
                             <select value={newCustomEvent.category} onChange={e=>setNewCustomEvent({...newCustomEvent, category: e.target.value as EventCategory})} className="dashboard-liquid-select w-full rounded-xl px-4 py-3 text-sm font-semibold outline-none appearance-none">
                                 {categories.filter(c => c !== 'All').map(c => <option key={c} value={c}>{c}</option>)}
                             </select>
                         </div>
                         <div>
                             <label className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2 block">Country (Optional)</label>
                             <input type="text" value={newCustomEvent.country} onChange={e=>setNewCustomEvent({...newCustomEvent, country: e.target.value})} className="dashboard-liquid-input w-full rounded-xl px-4 py-3 text-sm font-semibold outline-none" placeholder="E.g. USA, Global" />
                         </div>
                     </div>
                     <div className="flex gap-3">
                         <button onClick={() => setAddCustomModalOpen(false)} className="dashboard-liquid-ghost flex-1 py-3 font-bold text-sm rounded-xl">Cancel</button>
                         <button onClick={handleAddCustomEvent} disabled={!newCustomEvent.title || !newCustomEvent.date} className="liquid-button-primary flex-1 py-3 !text-white font-bold text-sm rounded-xl disabled:opacity-50 tracking-wide shadow-md">Save Event</button>
                     </div>
                 </motion.div>
             </div>
         )}
       </AnimatePresence>
        </>,
        document.body
      ) : null}
    </div>
  );
}
