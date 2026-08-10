module.exports = {
  index: (req, res) => {
    res.render('home', {
      pageTitle: 'Trilha dos Quilombos',
      subtitle: 'Aventura, Natureza e Adrenalina',
      description:
        'Prepare-se para um percurso incrível, repleto de desafios e paisagens únicas. A trilha contará com toda a estrutura necessária para garantir conforto e segurança aos participantes.',
      // Métricas da trilha
      distance: '40 km',
      tipo: 'circular',
      tempoMedio: '3h 40m',
     
    });
  },
};