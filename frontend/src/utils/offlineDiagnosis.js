const guidance = [
  {
    match: /swell|bulg|smok|spark|burning/i,
    fault: "Possible battery or electrical safety issue",
    steps: ["Stop using and charging the device.", "Keep it away from heat and flammable materials.", "Arrange a professional inspection without opening the device."],
  },
  {
    match: /crack|flicker|black screen|display|touch/i,
    fault: "Possible display or display connector issue",
    steps: ["Record whether the glass is cracked and when the problem began.", "If safe, check whether the device still powers on and produces sound or vibration.", "Have a technician inspect the screen and connector before ordering parts."],
  },
  {
    match: /charg|usb|port|cable/i,
    fault: "Possible charging accessory, port, or battery issue",
    steps: ["Try a known-good compatible charger and cable.", "Check for visible debris without inserting metal tools or liquid.", "Ask a technician to test the port and battery."],
  },
  {
    match: /heat|hot|shut.?down|fan/i,
    fault: "Possible thermal or power issue",
    steps: ["Stop use if the device becomes unusually hot.", "Record how long it takes to shut down and whether a fan runs.", "Have a technician inspect cooling, power delivery, and battery condition."],
  },
  {
    match: /drain|battery|power/i,
    fault: "Possible battery health or background software issue",
    steps: ["Record battery drain over a typical hour of use.", "Check battery health and recent software changes where the device supports it.", "Ask a technician to test battery capacity and charging behavior."],
  },
  {
    match: /keyboard|key|storage|ssd|drive/i,
    fault: "Possible input or storage issue",
    steps: ["Back up important data if the device remains usable.", "Record which keys or files are affected.", "Have a technician run hardware diagnostics before replacing parts."],
  },
];

export function offlineGuidance(deviceType, deviceModel, symptoms) {
  const match = guidance.find(item => item.match.test(symptoms));
  return {
    heading: match?.fault || `Unconfirmed ${deviceType.toLowerCase()} fault`,
    context: `${deviceModel} · ${deviceType}`,
    steps: match?.steps || [
      "Record when the symptom started and what changed beforehand.",
      "Avoid disassembly or repeated charging if there is heat or physical damage.",
      "Ask a technician to inspect the device before replacing parts.",
    ],
  };
}
