import { useEffect, useState } from "react";

export function Topbar({ user, day, onAction }) {
  const [temperature, setTemperature] = useState(null);

  const formattedDate = new Date(`${day}T12:00:00`).toLocaleDateString("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  useEffect(() => {
    const controller = new AbortController();
    async function loadWeather() {
      try {
        const response = await fetch(
          "https://api.open-meteo.com/v1/forecast?latitude=35.2828&longitude=-120.6596&current=temperature_2m&temperature_unit=fahrenheit",
          { signal: controller.signal }
        );
        if (!response.ok) throw new Error("Weather unavailable");
        const data = await response.json();
        const value = data.current?.temperature_2m;
        setTemperature(typeof value === "number" ? Math.round(value) : null);
      } catch {
        setTemperature(null);
      }
    }

    loadWeather();
    return () => controller.abort();
  }, []);


  return (
    <header className="topbar">
      <span className="portal-label">{user.role === "customer" ? "YOUR SEASIDE STAY" : `${user.role.toUpperCase()} PORTAL`}</span>
      <div className="top-actions">
        <div className="date">
          <b>{formattedDate}</b>
          <small>
            {temperature === null ? "Weather Unavailable · San Luis Obispo, CA" : `${temperature}°F · San Luis Obispo, CA`}
          </small>
        </div>
        {user.role === "customer" && <button className="new-btn" onClick={onAction}>
          + New reservation
        </button>}
      </div>
    </header>
  );
}
