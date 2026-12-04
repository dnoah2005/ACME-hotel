import { useEffect, useState } from "react";

export function Topbar({ onAction }) {
  const [temperature, setTemperature] = useState(null);

  const formattedDate = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
  });

  useEffect(() => {
    async function loadWeather() {
      try {
        const response = await fetch(
          "https://api.open-meteo.com/v1/forecast?latitude=35.2828&longitude=-120.6596&current=temperature_2m&temperature_unit=fahrenheit"
        );

        const data = await response.json();
        setTemperature(Math.round(data.current.temperature_2m));
      } catch {
        setTemperature(null);
      }
    }

    loadWeather();
  }, []);


  return (
    <header className="topbar">
      <div className="search">
        Search
        <span>Search guests, rooms, reservations...</span>
      </div>
      <div className="top-actions">
        <button className="circle">
          Alerts<em>3</em>
        </button>
        <button className="circle">Clock</button>
        <div className="date">
          <b>{formattedDate}</b>
          <small>
            {temperature === null ? "Weather Unavailable · San Luis Obispo, CA" : `${temperature}°F · San Luis Obispo, CA`}
          </small>
        </div>
        <button className="new-btn" onClick={onAction}>
          + New reservation
        </button>
      </div>
    </header>
  );
}
