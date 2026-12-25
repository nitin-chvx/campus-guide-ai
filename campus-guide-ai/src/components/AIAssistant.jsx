import { useEffect, useRef, useState } from "react";

const normalizeBlockName = (value) => String(value || "").trim().toLowerCase().replace(/\s+block$/, "").trim();

function AIAssistant({
  apiBaseUrl,
  onViewOnMap,
  canViewOnMap,
  campusLocations = [],
  selectedBuildingId,
  selectedBuildingName,
  selectedLocationContext,
  onClearBuildingContext,
}) {
  const [message, setMessage] = useState("");
  const [isTyping, setIsTyping] = useState(false);

  const chatMessagesRef = useRef(null);
  const requestInFlightRef = useRef(false);

  const [messages, setMessages] = useState([
    {
      role: "ai",
      text: "Hi! I'm the Campus Assistant. I can help you find verified information from the Mangalayatan University directory.",
    },
  ]);

  const startNewConversation = () => {
    setMessages([{ role: "ai", text: "Hi! I'm the Campus Assistant. I can help with verified campus information and general study questions." }]);
    setMessage("");
    onClearBuildingContext?.();
  };

  // =========================================================
  // AUTO SCROLL
  // =========================================================

  useEffect(() => {
    const chatMessages = chatMessagesRef.current;
    if (!chatMessages) return undefined;

    const frame = window.requestAnimationFrame(() => {
      chatMessages.scrollTo({
        top: chatMessages.scrollHeight,
        behavior: "smooth",
      });
    });

    return () => window.cancelAnimationFrame(frame);
  }, [messages, isTyping]);


  // =========================================================
  // SEND MESSAGE
  // =========================================================

  const sendMessage = async (customMessage = null, isRetry = false) => {
    const question = (
      customMessage !== null
        ? customMessage
        : message
    ).trim();

    if (!question || requestInFlightRef.current || isTyping) return;

    requestInFlightRef.current = true;

    if (!isRetry) {
      setMessages((prev) => [
        ...prev,
        {
          role: "user",
          text: question,
        },
      ]);
      setMessage("");
    }
    setIsTyping(true);

    try {
      const requestBody = {
        message: question,
        history: (isRetry ? messages.slice(0, -1) : messages)
          .filter((item, index, conversation) => {
            if (!isRetry || item.role !== "user" || item.text !== question) return true;
            return index !== conversation.findLastIndex((entry) => entry.role === "user" && entry.text === question);
          })
          .filter((item) => (item.role === "user" || item.role === "ai") && item.text && !item.retryQuestion)
          .slice(-12)
          .map((item) => ({ role: item.role === "ai" ? "assistant" : "user", content: item.text.slice(0, 1200) })),
      };
      if (selectedBuildingId) requestBody.buildingId = selectedBuildingId;
      else if (selectedLocationContext) requestBody.locationContext = selectedLocationContext;
      else if (/\b(it|its|there|that place|that building|this building|tell me more|more about it|those facilities|that facility)\b/i.test(question)) {
        const previousBuilding = [...messages].reverse().find((item) => item.role === "ai" && item.buildings?.length)?.buildings?.[0];
        if (previousBuilding?.id) requestBody.buildingId = previousBuilding.id;
      }

      const response = await fetch(`${apiBaseUrl}/api/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(requestBody),
      });

      let result = null;
      try {
        result = await response.json();
      } catch {
        // Handle non-JSON responses below with a friendly message.
      }

      if (!response.ok) {
        const serverMessage = typeof result?.message === "string"
          ? result.message.trim()
          : "";
        throw new Error(
          serverMessage ||
            `Campus AI couldn't answer right now (HTTP ${response.status}). Please try again.`
        );
      }

      if (
        result?.success !== true ||
        typeof result.answer !== "string" ||
        !result.answer.trim()
      ) {
        throw new Error("Campus AI returned an unexpected response. Please try again.");
      }

      if (selectedBuildingId && result.contextBuilding && result.contextBuilding.id !== selectedBuildingId) {
        throw new Error("The selected campus building could not be verified. Please try again.");
      }

      setMessages((prev) => [
        ...prev.map((item) =>
          item.retryQuestion === question
            ? { ...item, retryQuestion: undefined }
            : item
        ),
        {
          role: "ai",
          text: result.answer.trim(),
          verified: result.verified === true,
          buildings: Array.isArray(result.buildings)
            ? result.buildings.filter((building) =>
                building?.is_verified === true &&
                typeof building.name === "string" &&
                typeof building.type === "string"
              )
            : result.contextBuilding?.is_verified === true
              ? [result.contextBuilding]
              : [],
          contextBuilding: result.contextBuilding?.is_verified === true ? result.contextBuilding : null,
          rooms: Array.isArray(result.rooms) ? result.rooms : [],
        },
      ]);
    } catch (error) {
      console.error("Campus chat request failed:", error);

      const errorMessage = error instanceof TypeError
        ? "I couldn't connect to Campus AI. Check your connection and try again."
        : error instanceof Error
          ? error.message
          : "Campus AI couldn't answer right now. Please try again.";

      setMessages((prev) => [
        ...prev,
        {
          role: "ai",
          text: errorMessage,
          retryQuestion: question,
        },
      ]);
    } finally {
      requestInFlightRef.current = false;
      setIsTyping(false);
    }
  };


  // =========================================================
  // ENTER KEY
  // =========================================================

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };


  // =========================================================
  // SUGGESTIONS
  // =========================================================

  const suggestions = [
    "Where is the Central Library?",
    "Where is the cafeteria?",
    "What facilities are available?",
  ];


  return (
    <main className="ai-page">

      {/* =====================================================
          HEADER
          ===================================================== */}

      <section className="ai-header">

        <div className="ai-heading">

          <div className="ai-eyebrow">
            <span className="ai-eyebrow-dot"></span>
            CAMPUS ASSISTANT
          </div>

          <h1>
            Ask Campus <em>AI.</em>
          </h1>

          <p>
            Explore verified campus information or get help understanding study topics.
          </p>

        </div>


        {/* VERIFIED STATUS */}

        <div className="ai-status">

          <span className="ai-status-dot"></span>

          <div>
            <strong>Verified data</strong>
            <small>Campus directory</small>
          </div>

        </div>

      </section>


      {/* =====================================================
          CHAT
          ===================================================== */}

      <section className="chat-container">

        {/* CHAT HEADER */}

        <div className="chat-topbar">

          <div className="chat-agent">

            <div className="chat-agent-icon">
              ✦
            </div>

            <div>
              <strong>Campus Assistant</strong>

              <span>
                Verified campus data and general study help
              </span>
            </div>

          </div>

          {(selectedBuildingId || selectedLocationContext) && (
            <div className="assistant-building-context" aria-live="polite">
              <div>
                <span>{selectedLocationContext ? "UNVERIFIED LOCATION CONTEXT" : "ASKING ABOUT"}</span>
                <strong>{selectedBuildingName || selectedLocationContext?.name || "Verified campus building"}</strong>
              </div>
              <button
                type="button"
                onClick={onClearBuildingContext}
                disabled={isTyping}
              >
                Clear
              </button>
            </div>
          )}


          <div className="chat-online">
            <span></span>
            Campus records + Gemini
          </div>

          <button type="button" className="new-chat-button" onClick={startNewConversation} disabled={isTyping}>
            New chat
          </button>

        </div>


        {/* ===================================================
            MESSAGES
            =================================================== */}

        <div className="chat-messages" ref={chatMessagesRef}>

          {messages.map((msg, index) => (

            <div
              key={index}
              className={`chat-message ${
                msg.role === "user"
                  ? "user-message"
                  : "ai-message"
              } ${msg.buildings?.length || msg.rooms?.length ? "has-building-results" : ""}`}
            >

              {/* AI AVATAR */}

              {msg.role === "ai" && (
                <div className="ai-avatar">
                  ✦
                </div>
              )}


              <div className="message-wrapper">

                <div className="message-content">
                  <MessageText text={msg.text} />
                </div>

                {msg.buildings?.length > 0 && (
                  <div className="building-result-list">
                    {msg.buildings.map((building) => {
                      const hasCoordinates =
                        Number.isFinite(building.latitude) &&
                        building.latitude >= -90 &&
                        building.latitude <= 90 &&
                        Number.isFinite(building.longitude) &&
                        building.longitude >= -180 &&
                        building.longitude <= 180;

                      return (
                        <article className="building-result-card" key={building.id}>
                          <div className="building-result-heading">
                            <div>
                              <span className="building-result-type">{building.type}</span>
                              <h3>{building.name}</h3>
                            </div>
                            <span className="building-result-verified">Verified</span>
                          </div>

                          <dl className="building-result-details">
                            <div>
                              <dt>Description</dt>
                              <dd>{building.description || "Unavailable in verified records."}</dd>
                            </div>
                            <div>
                              <dt>Zone</dt>
                              <dd>{building.zone || "Unavailable in verified records."}</dd>
                            </div>
                            {hasCoordinates && (
                              <div>
                                <dt>Coordinates</dt>
                                <dd>{`${building.latitude}, ${building.longitude}`}</dd>
                              </div>
                            )}
                          </dl>

                          {building.is_verified === true && building.id && (
                            <div className="building-map-action">
                            <button
                              type="button"
                              className="building-map-button"
                              disabled={!canViewOnMap?.(building)}
                              onClick={() => onViewOnMap?.(building)}
                            >
                              View on Map
                              <span aria-hidden="true">→</span>
                            </button>
                            {!canViewOnMap?.(building) && (
                              <small className="building-map-unavailable">
                                Map selection is unavailable because this record is not in the loaded verified location list.
                              </small>
                            )}
                            </div>
                          )}
                        </article>
                      );
                    })}
                  </div>
                )}

                {msg.rooms?.length > 0 && (
                  <div className="building-result-list room-result-list" aria-label="Classroom results">
                    {msg.rooms.slice(0, 5).map((room, index) => {
                      const hasValue = (value) => value !== null && value !== undefined && String(value).trim() !== "";
                      const matchingBlock = campusLocations.find((location) =>
                        location?.is_verified === true && normalizeBlockName(location.name) === normalizeBlockName(room?.block)
                      );
                      const canOpenMap = Boolean(matchingBlock && canViewOnMap?.(matchingBlock));
                      const details = [
                        ["Block", room?.block],
                        ["Floor", room?.floor],
                        ["Department", room?.academicUnit ?? room?.department],
                        ["Room type", room?.roomType],
                      ].filter(([, value]) => hasValue(value));

                      return (
                        <article className="building-result-card room-result-card" key={room?.id || `${room?.roomNumber || "room"}-${index}`}>
                          {hasValue(room?.roomNumber) && (
                            <div className="building-result-heading room-result-heading">
                              <div><h3>{room.roomNumber}</h3></div>
                            </div>
                          )}
                          {details.length > 0 && (
                            <dl className="building-result-details room-result-details">
                              {details.map(([label, value]) => (
                                <div key={label}>
                                  <dt>{label}</dt>
                                  <dd>{String(value)}</dd>
                                </div>
                              ))}
                            </dl>
                          )}
                          {canOpenMap && (
                            <div className="building-map-action">
                              <button type="button" className="building-map-button" onClick={() => onViewOnMap?.(matchingBlock)}>
                                View on Map <span aria-hidden="true">→</span>
                              </button>
                            </div>
                          )}
                        </article>
                      );
                    })}
                    {msg.rooms.length > 5 && <p className="room-result-more">+{msg.rooms.length - 5} more</p>}
                  </div>
                )}


                {/* VERIFIED LABEL */}

                {msg.role === "ai" && msg.retryQuestion && (
                  <button
                    type="button"
                    className="suggestion-button chat-retry-button"
                    onClick={() => sendMessage(msg.retryQuestion, true)}
                    disabled={isTyping}
                  >
                    Retry
                    <span className="suggestion-arrow">↻</span>
                  </button>
                )}

                {msg.role === "ai" && msg.verified && (
                  <span className="verified-label">
                    ✓ Verified campus information
                  </span>
                )}

              </div>

            </div>

          ))}


          {/* =================================================
              TYPING INDICATOR
              ================================================= */}

          {isTyping && (

            <div className="chat-message ai-message">

              <div className="ai-avatar">
                ✦
              </div>

              <div className="typing-bubble">

                <span></span>
                <span></span>
                <span></span>

              </div>

            </div>

          )}

        </div>


        {/* ===================================================
            INPUT
            =================================================== */}

        <div className="chat-input-area">

          <div className="chat-input-wrapper">

            <textarea
              rows={1}
              placeholder="Ask about your campus..."
              value={message}
              onChange={(e) =>
                setMessage(e.target.value)
              }
              onKeyDown={handleKeyDown}
              disabled={isTyping}
              aria-label="Ask the Campus Assistant"
              aria-describedby="chat-input-hint"
            />


            <button
              className="send-button"
              onClick={() => sendMessage()}
              disabled={
                !message.trim() || isTyping
              }
              aria-label="Send message"
            >
              ↑
            </button>

          </div>

          <small className="input-hint" id="chat-input-hint">
            Press Enter to send · Shift + Enter for a new line
          </small>

        </div>

      </section>


      {/* =====================================================
          SUGGESTIONS
          ===================================================== */}

      {messages.length === 1 && (
      <>
      <section className="ai-suggestions">

        <div className="suggestion-heading">

          <span className="suggestion-label">
            TRY ASKING
          </span>

          <span className="suggestion-line"></span>

        </div>


        <div className="suggestion-list">

          {suggestions.map((suggestion) => (

            <button
              key={suggestion}
              className="suggestion-button"
              onClick={() =>
                sendMessage(suggestion)
              }
              disabled={isTyping}
            >
              <span>{suggestion}</span>
              <span className="suggestion-arrow">
                →
              </span>
            </button>

          ))}

        </div>

      </section>


      {/* =====================================================
          TRUST NOTE
          ===================================================== */}

      <div className="ai-trust-note">

        <span>✦</span>

        <p>
          Campus answers use verified directory records. General study explanations are not official university information.
        </p>

      </div>
      </>
      )}

    </main>
  );
}

function MessageText({ text }) {
  const lines = text.split(/\r?\n/);
  return (
    <div className="message-text" aria-live="polite">
      {lines.map((line, index) => {
        const bullet = line.match(/^\s*[-*•]\s+(.+)$/);
        const content = bullet ? `• ${bullet[1]}` : line || "\u00a0";
        const parts = content.split(/(\*\*[^*]+\*\*)/g);
        return (
          <p key={`${index}-${line.slice(0, 20)}`}>
            {parts.map((part, partIndex) => part.startsWith("**") && part.endsWith("**")
              ? <strong key={partIndex}>{part.slice(2, -2)}</strong>
              : part)}
          </p>
        );
      })}
    </div>
  );
}


export default AIAssistant;
