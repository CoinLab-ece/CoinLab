import { createContext, useContext, useEffect, useState } from 'react';

const MarketContext = createContext({});

export function MarketProvider({ children }) {
  const [prices, setPrices] = useState({});

  useEffect(() => {
    let socket;
    let timer;
    let stopped = false;

    const connect = () => {
      const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
      socket = new WebSocket(`${protocol}://${window.location.host}/ws`);
      socket.onmessage = (event) => {
        const message = JSON.parse(event.data);
        if (message.type === 'prices') setPrices(message.prices);
        if (message.type === 'notification') {
          window.dispatchEvent(new CustomEvent('coinlab-notif', { detail: message.notification }));
        }
      };
      socket.onclose = () => {
        if (!stopped) timer = setTimeout(connect, 2000);
      };
    };

    connect();
    apiPrices();

    return () => {
      stopped = true;
      clearTimeout(timer);
      socket?.close();
    };

    function apiPrices() {
      fetch('/api/market/prices')
        .then((response) => response.json())
        .then((data) => {
          if (data.prices) setPrices(data.prices);
        })
        .catch(() => {});
    }
  }, []);

  return <MarketContext.Provider value={prices}>{children}</MarketContext.Provider>;
}

export function usePrices() {
  return useContext(MarketContext);
}
