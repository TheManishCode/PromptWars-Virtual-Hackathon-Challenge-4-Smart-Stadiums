"use client";

import { SkylineSvg } from "@/components/svg/decorative";

export function Footer() {
  return (
    <footer className="footer-wrap" aria-label="Footer">
      <div className="inner">
        <div className="footer-cols">
          <div>
            <a href="#stadiums">Stadium</a>
            <a href="#groups">World cup</a>
            <a href="#fan">Fan Guide</a>
          </div>
          <div>
            <a href="#news">Adventure</a>
            <a href="#news">Art &amp; Culture</a>
            <a href="#fan">Cultural Awareness</a>
            <a href="#stadiums">Stay Meridian</a>
          </div>
          <div>
            <a href="#news">Facebook</a>
            <a href="#news">Twitter</a>
            <a href="#news">Youtube</a>
            <a href="#news">Instagram</a>
          </div>
        </div>
        <div className="footer-legal">
          <a href="#main">Privacy Policy</a>
          <a href="#main">Terms of Service</a>
          <a href="#main">Advertise</a>
          <span>All rights reserved by Meridian&apos;26</span>
        </div>
        <p className="footer-note">
          All match, occupancy, incident, and transport data on this page is simulated for demonstration. A real
          deployment would apply the tournament&apos;s data protection policy to any personal or operational data it
          handles.
        </p>
      </div>

      <SkylineSvg />
    </footer>
  );
}
