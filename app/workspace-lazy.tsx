"use client";
import dynamic from 'next/dynamic';
// The working app is large. It is its own chunk, so the public home and pricing pages never download it.
const Workspace=dynamic(()=>import('./workspace'));
export default function WorkspaceLazy(){return <Workspace/>;}
