//! Opens what DEFLATE packed (RFC 1951). It never writes more than it was told to expect.

const MOST_BITS: usize = 15;
const END: usize = 256;
/// The length codes of a block arrive in this order.
const ORDER: [usize; 19] = [
    16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15,
];
/// For each symbol after `END`: the shortest length, and how many bits are added to it.
const LENGTHS: [(usize, u32); 29] = [
    (3, 0),
    (4, 0),
    (5, 0),
    (6, 0),
    (7, 0),
    (8, 0),
    (9, 0),
    (10, 0),
    (11, 1),
    (13, 1),
    (15, 1),
    (17, 1),
    (19, 2),
    (23, 2),
    (27, 2),
    (31, 2),
    (35, 3),
    (43, 3),
    (51, 3),
    (59, 3),
    (67, 4),
    (83, 4),
    (99, 4),
    (115, 4),
    (131, 5),
    (163, 5),
    (195, 5),
    (227, 5),
    (258, 0),
];
/// The same, for how far back the copy starts.
const DISTANCES: [(usize, u32); 30] = [
    (1, 0),
    (2, 0),
    (3, 0),
    (4, 0),
    (5, 1),
    (7, 1),
    (9, 2),
    (13, 2),
    (17, 3),
    (25, 3),
    (33, 4),
    (49, 4),
    (65, 5),
    (97, 5),
    (129, 6),
    (193, 6),
    (257, 7),
    (385, 7),
    (513, 8),
    (769, 8),
    (1025, 9),
    (1537, 9),
    (2049, 10),
    (3073, 10),
    (4097, 11),
    (6145, 11),
    (8193, 12),
    (12289, 12),
    (16385, 13),
    (24577, 13),
];

#[derive(Debug, PartialEq, Eq)]
pub(super) enum Broken {
    Damaged,
    /// It goes on after the size it announced.
    Endless,
}

/// The `size` bytes that `data` holds.
pub(super) fn inflate(data: &[u8], size: usize) -> Result<Vec<u8>, Broken> {
    let mut bits = Bits {
        data,
        at: 0,
        held: 0,
        count: 0,
    };
    let mut out = Vec::new();
    loop {
        let is_last = bits.take(1)? == 1;
        match bits.take(2)? {
            0 => bits.copy_plain(&mut out, size)?,
            1 => {
                let mut lengths = [8; 288];
                lengths[144..256].fill(9);
                lengths[256..280].fill(7);
                open_block(
                    &mut bits,
                    &mut out,
                    size,
                    &Codes::new(&lengths)?,
                    &Codes::new(&[5; 30])?,
                )?;
            }
            2 => {
                let (symbols, distances) = read_codes(&mut bits)?;
                open_block(&mut bits, &mut out, size, &symbols, &distances)?;
            }
            _ => return Err(Broken::Damaged),
        }
        if is_last {
            break;
        }
    }
    if out.len() == size {
        Ok(out)
    } else {
        Err(Broken::Damaged)
    }
}

struct Bits<'a> {
    data: &'a [u8],
    at: usize,
    held: u32,
    count: u32,
}

impl Bits<'_> {
    /// At most 13, the first bit of a byte first.
    fn take(&mut self, count: u32) -> Result<usize, Broken> {
        while self.count < count {
            let byte = *self.data.get(self.at).ok_or(Broken::Damaged)?;
            self.held |= u32::from(byte) << self.count;
            self.at += 1;
            self.count += 8;
        }
        let value = self.held & ((1 << count) - 1);
        self.held >>= count;
        self.count -= count;
        Ok(value as usize)
    }

    /// A block that is not packed starts at the next whole byte.
    fn copy_plain(&mut self, out: &mut Vec<u8>, size: usize) -> Result<(), Broken> {
        (self.held, self.count) = (0, 0);
        let mut number = || Ok(self.take(8)? | self.take(8)? << 8);
        let (length, check) = (number()?, number()?);
        if length != !check & 0xffff {
            return Err(Broken::Damaged);
        }
        let plain = self
            .data
            .get(self.at..self.at + length)
            .ok_or(Broken::Damaged)?;
        has_room(out, length, size)?;
        out.extend_from_slice(plain);
        self.at += length;
        Ok(())
    }
}

fn has_room(out: &[u8], more: usize, size: usize) -> Result<(), Broken> {
    if out.len() + more > size {
        Err(Broken::Endless)
    } else {
        Ok(())
    }
}

/// Codes of 1 to 15 bits. Those of one length follow each other, so counting them is enough to read one.
struct Codes {
    counts: [usize; MOST_BITS + 1],
    symbols: Vec<usize>,
}

impl Codes {
    fn new(lengths: &[u8]) -> Result<Self, Broken> {
        let mut counts = [0; MOST_BITS + 1];
        for &length in lengths.iter().filter(|length| **length > 0) {
            counts[usize::from(length)] += 1;
        }
        let mut free: usize = 1;
        for count in &counts[1..] {
            free = (2 * free).checked_sub(*count).ok_or(Broken::Damaged)?;
        }
        let mut symbols: Vec<usize> = (0..lengths.len())
            .filter(|&symbol| lengths[symbol] > 0)
            .collect();
        symbols.sort_by_key(|&symbol| lengths[symbol]);
        Ok(Self { counts, symbols })
    }

    fn read(&self, bits: &mut Bits) -> Result<usize, Broken> {
        let (mut code, mut first, mut before) = (0, 0, 0);
        for count in &self.counts[1..] {
            code |= bits.take(1)?;
            if code < first + count {
                return Ok(self.symbols[before + code - first]);
            }
            before += count;
            first = (first + count) << 1;
            code <<= 1;
        }
        Err(Broken::Damaged)
    }
}

/// The codes of a block are packed too, with codes of their own.
fn read_codes(bits: &mut Bits) -> Result<(Codes, Codes), Broken> {
    let symbols = bits.take(5)? + 257;
    let distances = bits.take(5)? + 1;
    let own = bits.take(4)? + 4;
    if symbols > 286 || distances > 30 {
        return Err(Broken::Damaged);
    }
    let mut lengths = [0; 19];
    for &place in &ORDER[..own] {
        lengths[place] = bits.take(3)? as u8;
    }
    let codes = Codes::new(&lengths)?;
    let mut lengths: Vec<u8> = Vec::new();
    while lengths.len() < symbols + distances {
        let (value, times) = match codes.read(bits)? {
            16 => (*lengths.last().ok_or(Broken::Damaged)?, bits.take(2)? + 3),
            17 => (0, bits.take(3)? + 3),
            18 => (0, bits.take(7)? + 11),
            length => (length as u8, 1),
        };
        lengths.extend(std::iter::repeat_n(value, times));
    }
    if lengths.len() > symbols + distances || lengths[END] == 0 {
        return Err(Broken::Damaged);
    }
    let (symbols, distances) = lengths.split_at(symbols);
    Ok((Codes::new(symbols)?, Codes::new(distances)?))
}

fn open_block(
    bits: &mut Bits,
    out: &mut Vec<u8>,
    size: usize,
    symbols: &Codes,
    distances: &Codes,
) -> Result<(), Broken> {
    loop {
        let symbol = symbols.read(bits)?;
        if symbol == END {
            return Ok(());
        }
        if symbol < END {
            has_room(out, 1, size)?;
            out.push(symbol as u8);
            continue;
        }
        let &(length, more) = LENGTHS.get(symbol - END - 1).ok_or(Broken::Damaged)?;
        let length = length + bits.take(more)?;
        let &(back, more) = DISTANCES
            .get(distances.read(bits)?)
            .ok_or(Broken::Damaged)?;
        let back = back + bits.take(more)?;
        has_room(out, length, size)?;
        let start = out.len().checked_sub(back).ok_or(Broken::Damaged)?;
        // one by one: it can copy what it has just written
        for at in start..start + length {
            out.push(out[at]);
        }
    }
}
