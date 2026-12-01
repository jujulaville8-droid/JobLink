"use client";

import { useProgressRouter } from "@/lib/progress-router";
import { useState } from "react";
;

export default function SearchBar({ targetPath = "/jobs" }: { targetPath?: string }) {
  const router = useProgressRouter();
  const [keyword, setKeyword] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (keyword.trim()) params.set("q", keyword.trim());
    router.push(`${targetPath}?${params.toString()}`);
  };

  return (
    <form onSubmit={handleSubmit} className="w-full max-w-2xl mx-auto">
      <div className="flex flex-col sm:flex-row bg-white rounded-2xl sm:rounded-[16px] shadow-xl shadow-black/10 overflow-hidden border border-white/20">
        {/* Search input */}
        <div className="flex items-center flex-1 px-5 py-3.5">
          <svg
            className="h-4.5 w-4.5 text-text-muted shrink-0 mr-3"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input
            type="text"
            placeholder="Search jobs, skills, or companies"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            className="w-full bg-transparent text-text placeholder:text-text-muted outline-none !outline-none focus:!outline-none focus-visible:!outline-none text-[15px]"
          />
        </div>

        {/* Search button — gold accent */}
        <button
          type="submit"
          className="bg-accent-warm hover:bg-accent-warm-hover text-white font-semibold px-8 py-3.5 transition-all duration-300 text-[15px] cursor-pointer sm:rounded-r-[16px] hover:shadow-lg hover:shadow-accent-warm/20"
        >
          Search Jobs
        </button>
      </div>
    </form>
  );
}
