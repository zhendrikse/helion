import {
    Simulation, Domain, Complex, ComplexFunction, ComplexSurfaceView2D,
    ComplexColorMappers, DropdownMenu
} from '../../../src/index.js';

/*
 * Euler–Maclaurin expansion:
 *
 * zeta(s) = sum(n=1..N-1) n^(-s)
 *         + N^(1-s)/(s-1) + N^(-s)/2
 *         + sum(k=1..p) B_(2k)/(2k)! (s)_(2k-1) N^(-s-2k+1)
 *
 * This analytically continues zeta beyond the half-plane Re(s) > 1.
 * The chosen N and number of correction terms are tuned for the
 * displayed critical strip and the first few non-trivial zeros.
 */
const EULER_MACLAURIN_TERMS = [
    1 / 12,
    -1 / 720,
    1 / 30240,
    -1 / 1209600,
    1 / 47900160,
    -691 / 1307674368000,
    1 / 74724249600,
    -3617 / 10670622842880000
];

const SUM_LIMIT = 64;
const LOG_SUM_LIMIT = Math.log(SUM_LIMIT);
const LOG_INTEGERS = Array.from(
    { length: SUM_LIMIT - 1 },
    (_value, index) => Math.log(index + 1)
);

/** @param {number} re @param {number} im */
function complexExp(re, im) {
    const magnitude = Math.exp(re);
    return [magnitude * Math.cos(im), magnitude * Math.sin(im)];
}

/**
 * Evaluate the Riemann zeta function using the Euler–Maclaurin formula.
 *
 * @param {Complex} s
 * @returns {Complex}
 */
function riemannZeta(s) {
    const sigma = s.re;
    const t = s.im;

    // The function has a simple pole at s = 1. A finite, saturated
    // value keeps the singularity visible without introducing NaN pixels.
    if (Math.hypot(sigma - 1, t) < 1e-10)
        return new Complex(1e6, 0);

    let real = 0;
    let imag = 0;

    // Finite Dirichlet sum.
    for (let index = 0; index < LOG_INTEGERS.length; index++) {
        const logN = LOG_INTEGERS[index];
        const angle = -t * logN;
        const amplitude = Math.exp(-sigma * logN);
        real += amplitude * Math.cos(angle);
        imag += amplitude * Math.sin(angle);
    }

    // N^(1-s)/(s-1)
    const [tailReal, tailImag] = complexExp((1 - sigma) * LOG_SUM_LIMIT, -t * LOG_SUM_LIMIT);
    const denominator = (sigma - 1) ** 2 + t * t;
    real += (tailReal * (sigma - 1) + tailImag * t) / denominator;
    imag += (tailImag * (sigma - 1) - tailReal * t) / denominator;

    // One-half N^(-s).
    const [halfReal, halfImag] = complexExp(-sigma * LOG_SUM_LIMIT, -t * LOG_SUM_LIMIT);
    real += 0.5 * halfReal;
    imag += 0.5 * halfImag;

    // Bernoulli corrections. The rising factorial is accumulated
    // recursively, avoiding repeated products for each correction.
    let risingReal = sigma;
    let risingImag = t;
    for (let k = 0; k < EULER_MACLAURIN_TERMS.length; k++) {
        const order = 2 * k + 1;
        if (k > 0) {
            const firstFactor = sigma + order - 1;
            const secondFactor = sigma + order;
            const a = risingReal * firstFactor - risingImag * t;
            const b = risingReal * t + risingImag * firstFactor;
            risingReal = a * secondFactor - b * t;
            risingImag = a * t + b * secondFactor;
        }

        const [powerReal, powerImag] = complexExp(
            (-sigma - order) * LOG_SUM_LIMIT,
            -t * LOG_SUM_LIMIT
        );
        const termReal = risingReal * powerReal - risingImag * powerImag;
        const termImag = risingReal * powerImag + risingImag * powerReal;
        real += EULER_MACLAURIN_TERMS[k] * termReal;
        imag += EULER_MACLAURIN_TERMS[k] * termImag;
    }

    return new Complex(real, imag);
}

const zeta = new ComplexFunction({
    domain: new Domain([-0.5, 1.5], [-30, 30]),
    func: riemannZeta
});

const zetaView = new ComplexSurfaceView2D({
    // Keep every texel opaque; the complex color mapper itself encodes |zeta(s)|.
    brightnessFunction: () => 1
});

const simulation = Simulation.with({
    htmlDivId: 'riemannZetaContainer',
    viewport: { parameterMenuCollapsed: false },
    headUpDisplay: { enabled: false },
    infoPanel: {
        text: '<strong>The Riemann zeta function</strong><br>' +
            'Each point $s = \\sigma + it$ is colored by the complex value $\\zeta(s)$. ' +
            'Hue represents its phase and brightness its magnitude. ' +
            'The non-trivial zeros lie in the critical strip $0 < \\sigma < 1$.'
    }
});

simulation
    .bind(zeta.onceWith(zetaView))
    .append(new DropdownMenu()
        .for(new ComplexColorMappers())
        .onChange(value => zetaView.colorMapper = ComplexColorMappers.get(value)));

simulation.orthographic = true;
simulation.setLatexTitle('\\Large{\\zeta(s) = \\displaystyle\\sum_{n=1}^{\\infty} n^{-s}}');
simulation.frameSceneOn(zetaView);
