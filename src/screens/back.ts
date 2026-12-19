// Botón "atrás" de Android: cierra lo último que se abrió; si no hay nada, sale de la app.

import { App as NativeApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { useEffect, useRef } from 'react';

const stack: { current: () => void }[] = [];

export function listenBack(): void {
  if (!Capacitor.isNativePlatform()) return;
  void NativeApp.addListener('backButton', () => {
    const top = stack[stack.length - 1];
    if (top) top.current();
    else void NativeApp.exitApp();
  });
}

export function useBack(active: boolean, handler: () => void): void {
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => {
    if (!active) return;
    stack.push(ref);
    return () => {
      stack.splice(stack.indexOf(ref), 1);
    };
  }, [active]);
}
