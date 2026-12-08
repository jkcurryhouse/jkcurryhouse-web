export default function About() {
  return (
    <section id="about" className="section-pad bg-cream">
      <div className="container-pad">
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-16 items-center">

          {/* Text */}
          <div>
            <p className="eyebrow mb-3">Our Story</p>
            <h2 className="font-display text-4xl md:text-5xl text-charcoal-900 leading-tight mb-2">
              Welcome to JK Curry House<br />
              <em className="font-light text-spice-500">The Real Indian Kitchen</em>
            </h2>
            <div className="gold-divider !mx-0 mb-8" />

            <p className="text-gray-600 leading-relaxed mb-5 font-body">
              At JK Curry House, every dish is prepared with love, passion and care, bringing the authentic taste
              of India to your table. Inspired by the warmth of childhood memories and the comforting aromas of
              home-cooked meals, we take pride in sharing traditional flavours made with heart.
            </p>
            <p className="text-gray-600 leading-relaxed mb-5 font-body">
              For us, food is more than just a meal &ndash; it&rsquo;s a celebration of family, culture and
              togetherness. Every dish tells a story, and we are delighted to make you part of ours.
            </p>
            <p className="font-accent text-spice-500 text-xl italic mb-8">
              Authentic flavours. Homemade warmth. Made with love.
            </p>

            <div className="grid grid-cols-3 gap-6">
              {[
                { number: "Authentic", label: "Flavours of India" },
                { number: "Homemade", label: "Warmth in Every Dish" },
                { number: "With Love", label: "Passion & Care" },
              ].map((s) => (
                <div key={s.label} className="text-center border-t-2 border-gold pt-4">
                  <p className="font-display text-lg md:text-2xl font-bold text-spice-500">{s.number}</p>
                  <p className="text-xs text-gray-500 mt-1 leading-tight">{s.label}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Visual card stack */}
          <div className="relative h-[420px] hidden lg:block">
            {/* Back card */}
            <div
              className="absolute top-6 right-0 w-72 h-80 rotate-3"
              style={{ background: "linear-gradient(135deg, #1a1a1a, #0b0b0b)", border: "1px solid rgba(212,164,55,0.3)" }}
            >
              <div className="p-8 h-full flex flex-col justify-end">
                <p className="font-accent text-gold text-lg italic leading-snug">
                  &ldquo;Food is more than just a meal &ndash; it&rsquo;s a celebration of family, culture and togetherness.&rdquo;
                </p>
                <p className="text-gray-500 text-xs mt-3 font-body">— The JK Curry House Family</p>
              </div>
            </div>
            {/* Front card */}
            <div
              className="absolute top-0 left-0 w-72 h-80 -rotate-2 bg-spice-500 flex flex-col justify-between p-8"
            >
              <div className="text-white/20 font-display text-7xl font-bold leading-none">JK</div>
              <div>
                <p className="font-accent text-white text-2xl italic">Every dish<br />tells a<br />story</p>
                <div className="w-10 h-0.5 bg-gold mt-4" />
              </div>
            </div>
            {/* Floating element */}
            <div className="absolute bottom-0 right-8 bg-saffron-500 text-charcoal-900 px-6 py-4 rotate-1 shadow-lg">
              <p className="font-body text-xs font-semibold tracking-widest uppercase">Chippenham, SN15 1HA</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
