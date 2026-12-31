"use client";

import { useState, useMemo, useEffect } from "react";
import { createPortal } from "react-dom";
import { Calendar as CalendarIcon, Check, ChevronLeft, ChevronRight, Copy, Download, Heart, ImagePlus, Plus, Search, Sparkles, Tag, X } from "@/components/ui/kit-icons";
import { motion, AnimatePresence } from "framer-motion";
import { getAllEvents, CalendarEvent, EventCategory } from "@/data/events2026";
import { getActiveProvider, getProviderModels, syncProviderKeys } from "@/lib/ai-settings";
import Link from "next/link";
import "./events.css";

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

const dayOf = (date: string) => {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(y, m - 1, d);
};

/** A dot of colour for each kind of event, so a month can be read at a glance. */
const DOT: Record<string, string> = {
  "Global Holidays": "#4f9cf9", "Marketing Events": "#f5a524", "Social Media Days": "#ec6aa8", "Stock Content Ideas": "#a78bfa",
  "Religious Events": "#2fbf8f", "National Days": "#f2685f", Custom: "var(--primary)",
};
const dot = (category: string) => ({ "--dot": DOT[category] ?? "var(--primary)" }) as React.CSSProperties;

export default function EventCalendarPage() {
  const [currentDate, setCurrentDate] = useState(new Date(2026, 2, 1)); // Default for SSR
  const [selectedDate, setSelectedDate] = useState<Date | null>(null); // Start null to show all events in the month by default 
  
  // Filters
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [selectedCountry, setSelectedCountry] = useState<string>("All");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [savedOnly, setSavedOnly] = useState(false);
  const [today, setToday] = useState<Date | null>(null);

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
  const daysOfWeek = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const categories = ["All", "Global Holidays", "Marketing Events", "Social Media Days", "Stock Content Ideas", "Religious Events", "National Days", "Custom"];

  useEffect(() => {
     // Dynamically set to real current month/year
     const today = new Date();
     setCurrentDate(new Date(today.getFullYear(), today.getMonth(), 1));
     setToday(new Date(today.getFullYear(), today.getMonth(), today.getDate()));
     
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
        
        const eDate = dayOf(e.date);
        
        // Always constrain to the viewed month/year in right panel
        if (eDate.getMonth() !== currentMonth || eDate.getFullYear() !== currentYear) return false;

        // If a specific date is selected in the grid, only show that day
        if (selectedDate && (eDate.getDate() !== selectedDate.getDate() || eDate.getMonth() !== selectedDate.getMonth())) {
            return false;
        }
        
        return true;
    });

    return [...filtered].sort((a, b) => a.date.localeCompare(b.date));
  }, [currentMonth, currentYear, selectedDate, selectedCategory, selectedCountry, searchQuery, totalEvents]);

  const totalMonthEventsCount = useMemo(() => {
      let count = 0;
      totalEvents.forEach(e => {
          const eDate = dayOf(e.date);
          if (eDate.getMonth() === currentMonth && eDate.getFullYear() === currentYear 
              && (selectedCategory === "All" || e.category === selectedCategory)
              && (selectedCountry === "All" || e.country === selectedCountry)
              && (!searchQuery || e.title.toLowerCase().includes(searchQuery.toLowerCase()) || e.category.toLowerCase().includes(searchQuery.toLowerCase()))) {
             count++;
          }
      });
      return count;
  }, [currentMonth, currentYear, selectedCategory, selectedCountry, searchQuery, totalEvents]);

  // The next thing coming, looking into the new year when this one has nothing left.
  const nextUp = useMemo(() => {
    if (!today) return null;
    const from = getDateKey(today);
    const pool = [...getAllEvents(today.getFullYear()), ...getAllEvents(today.getFullYear() + 1), ...customEvents]
      .filter((e) => (selectedCategory === "All" || e.category === selectedCategory) && (selectedCountry === "All" || e.country === selectedCountry) && e.date >= from)
      .sort((a, b) => a.date.localeCompare(b.date));
    if (!pool.length) return null;
    const days = Math.round((dayOf(pool[0].date).getTime() - today.getTime()) / 86400000);
    return { event: pool[0], days, more: pool.filter((e) => e.date === pool[0].date).length - 1 };
  }, [today, customEvents, selectedCategory, selectedCountry]);

  const listed = savedOnly ? totalEvents.filter((e) => favorites.includes(e.id)).sort((a, b) => a.date.localeCompare(b.date)) : displayedEvents;
  const byDay: [string, CalendarEvent[]][] = [];
  for (const event of listed) {
    const last = byDay[byDay.length - 1];
    if (last?.[0] === event.date) last[1].push(event);
    else byDay.push([event.date, [event]]);
  }

  const goTo = (date: Date) => {
    setSavedOnly(false);
    setCurrentDate(new Date(date.getFullYear(), date.getMonth(), 1));
    setSelectedDate(date);
  };
  const goToday = () => {
    if (!today) return;
    setCurrentDate(new Date(today.getFullYear(), today.getMonth(), 1));
    setSelectedDate(null);
  };
  const openAdd = () => {
    const date = selectedDate ?? today;
    if (date) setNewCustomEvent((prev) => ({ ...prev, date: getDateKey(date) }));
    setAddCustomModalOpen(true);
  };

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
    <div className="ev mono-icons dashboard-liquid-page">
      <section className="ev-main" aria-labelledby="ev-title">
        <header className="ev-bar">
          <h1 id="ev-title">{fullMonths[currentMonth]} <span>{currentYear}</span></h1>
          <div className="ev-nav">
            <button type="button" onClick={handlePrevMonth} aria-label="Previous month" title="Previous month" className="ev-icon"><ChevronLeft size={18} /></button>
            <button type="button" onClick={goToday} className="ev-today">Today</button>
            <button type="button" onClick={handleNextMonth} aria-label="Next month" title="Next month" className="ev-icon"><ChevronRight size={18} /></button>
          </div>
          <span className="ev-count">{totalMonthEventsCount} events</span>
          <div className="ev-actions">
            <label className="ev-search">
              <Search size={15} />
              <span className="sr-only">Search events</span>
              <input type="text" placeholder="Search" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} />
            </label>
            <select aria-label="Filter by region" value={selectedCountry} onChange={(e) => setSelectedCountry(e.target.value)} className="ev-region">
              {uniqueCountries.map((country) => <option key={country} value={country}>{country === "All" ? "All regions" : country}</option>)}
            </select>
            <button type="button" onClick={exportCSV} title="Download calendar (CSV)" aria-label="Download event calendar CSV" className="ev-icon"><Download size={17} /></button>
            <button type="button" onClick={openAdd} className="ev-add"><Plus size={16} /><span>Add event</span></button>
          </div>
        </header>

        <div className="ev-kinds" role="group" aria-label="Filter by category">
          {categories.map((category) => (
            <button key={category} type="button" onClick={() => setSelectedCategory(category)} aria-pressed={selectedCategory === category} className="ev-kind" style={category === "All" ? undefined : dot(category)}>
              {category === "All" ? null : <i />}{category === "All" ? "All" : category.replace(/ (Holidays|Events|Days|Content Ideas)$/, "")}
            </button>
          ))}
        </div>

        <div className="ev-week">{daysOfWeek.map((day) => <span key={day}>{day}</span>)}</div>
        <div className="ev-grid">
          {calendarCells.map((cell) => {
            const dayKey = getDateKey(cell.date);
            const dayEvents = eventsByDate.get(dayKey) || [];
            const isSelected = Boolean(selectedDate && dayKey === getDateKey(selectedDate));
            return (
              <button
                key={dayKey}
                type="button"
                onClick={() => {
                  setSavedOnly(false);
                  if (!cell.isCurrentMonth) setCurrentDate(new Date(cell.date.getFullYear(), cell.date.getMonth(), 1));
                  setSelectedDate(isSelected ? null : cell.date);
                }}
                aria-label={`${fullMonths[cell.date.getMonth()]} ${cell.date.getDate()}, ${cell.date.getFullYear()}${dayEvents.length ? `, ${dayEvents.length} events: ${dayEvents.map((event) => event.title).join(", ")}` : ""}`}
                aria-pressed={isSelected}
                data-out={cell.isCurrentMonth ? undefined : "true"}
                data-today={today && dayKey === getDateKey(today) ? "true" : undefined}
                className="ev-day"
              >
                <span className="ev-num">{cell.date.getDate()}</span>
                {dayEvents.slice(0, 2).map((event) => <span key={event.id} className="ev-chip" style={dot(event.category)} title={event.title}>{event.title}</span>)}
                {dayEvents.length > 2 ? <span className="ev-more">+{dayEvents.length - 2} more</span> : null}
              </button>
            );
          })}
        </div>
      </section>

      <aside className="ev-side" aria-label="Upcoming events">
        {nextUp ? (
          <div className="ev-next" style={dot(nextUp.event.category)}>
            <button type="button" onClick={() => goTo(dayOf(nextUp.event.date))} className="ev-next-main">
              <small>Next up · {nextUp.days === 0 ? "today" : nextUp.days === 1 ? "tomorrow" : `in ${nextUp.days} days`}</small>
              <b>{nextUp.event.title}</b>
              <span>{dayOf(nextUp.event.date).getDate()} {months[dayOf(nextUp.event.date).getMonth()]} {dayOf(nextUp.event.date).getFullYear()}{nextUp.more > 0 ? ` · +${nextUp.more} more that day` : ""}</span>
            </button>
            <button type="button" onClick={() => startIdeaGeneration(nextUp.event)} className="ev-ideas"><Sparkles size={15} />Get ideas</button>
          </div>
        ) : null}

        <div className="ev-tabs" role="group" aria-label="Which events to list">
          <button type="button" aria-pressed={!savedOnly} onClick={() => setSavedOnly(false)}>{selectedDate ? `${selectedDate.getDate()} ${months[selectedDate.getMonth()]}` : months[currentMonth]}</button>
          <button type="button" aria-pressed={savedOnly} onClick={() => setSavedOnly(true)}><Heart size={13} />Saved</button>
          {selectedDate && !savedOnly ? <button type="button" className="ev-clear" onClick={() => setSelectedDate(null)}>Whole month</button> : null}
        </div>

        <div className="ev-list">
          {byDay.length === 0 ? (
            <p className="ev-empty"><CalendarIcon size={26} />{savedOnly ? "No saved events" : "No matching events"}</p>
          ) : byDay.map(([date, events]) => {
            const day = dayOf(date);
            return (
              <div key={date} className="ev-group" data-past={today && day < today ? "true" : undefined}>
                <button type="button" onClick={() => goTo(day)} className="ev-date" aria-label={`Show ${day.getDate()} ${months[day.getMonth()]} on the calendar`}>
                  <b>{day.getDate()}</b><span>{savedOnly ? months[day.getMonth()] : daysOfWeek[day.getDay()]}</span>
                </button>
                <ul>
                  {events.map((event) => {
                    const isFav = favorites.includes(event.id);
                    return (
                      <li key={event.id} style={dot(event.category)}>
                        <div>
                          <b>{event.title}</b>
                          <span>{event.category}{event.country ? ` · ${event.country}` : ""}</span>
                        </div>
                        <button type="button" onClick={(e) => toggleFavorite(event.id, e)} aria-pressed={isFav} title={isFav ? "Remove from saved" : "Save"} aria-label={isFav ? `Remove ${event.title} from saved` : `Save ${event.title}`} className="ev-icon ev-fav"><Heart size={15} /></button>
                        <button type="button" onClick={() => startIdeaGeneration(event)} title="Generate content ideas" aria-label={`Generate ideas for ${event.title}`} className="ev-icon"><Sparkles size={15} /></button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </div>
      </aside>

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
                               {copiedItem === "all" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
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
                               <p aria-live="polite" className={`text-xs font-medium ${copiedItem ? "text-primary" : "text-red-600 dark:text-red-300"}`}>{copyFeedback}</p>
                             ) : null}
                             {generatedIdeaData.uploader_insight ? (
                               <section className="rounded-2xl border border-primary/15 bg-primary/[0.045] p-4 sm:p-5">
                                 <div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.12em] text-primary">
                                   <Sparkles className="h-4 w-4" /> Uploader insight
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
                                     <ImagePlus className="h-4 w-4 text-primary" /> Stock image concepts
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
                                       <article key={itemKey} className="rounded-xl border border-primary/15 bg-primary/[0.045] p-4">
                                         <div className="mb-2 flex items-center justify-between gap-3">
                                           <span className="text-[12px] font-bold uppercase tracking-wider text-primary">Caption {index + 1}</span>
                                           <button type="button" onClick={() => void copyPlannerText(caption, itemKey)} className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-semibold text-primary transition hover:bg-primary/10">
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
