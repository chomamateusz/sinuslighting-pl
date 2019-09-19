var $ = jQuery.noConflict();
var simpleartigo = simpleartigo || {};

(function ($) {
  "use strict";

  simpleartigo.header = {

    stickyHeader: function () {

      if (!$('body').hasClass('no-sticky')) {

        if ($(window).scrollTop() > 0) {
          $(".header-main", "#artigo-masthead").addClass("sticky");
        } else {
          if ($(".header-main", "#artigo-masthead").hasClass("sticky")) {
            $(".header-main", "#artigo-masthead").removeClass("sticky");
          }
        }
      }
    },

    subMenu: function () {
      $('nav.main-nav ul li:has(ul)', "#artigo-masthead").addClass('artigo-has-sub-menu');
    },

    responsiveMenu: function () {

      $("#artigo-responsive-menu-trigger", "#artigo-masthead").on("click", function (e) {
        $("#artigo-responsive-menu-trigger").toggleClass("close");
        $(".main-nav > ul").toggleClass('show');
        return false;
      });
    },
  },

    simpleartigo.ui = {
      init: function () {

        simpleartigo.ui.lightBox();
        simpleartigo.ui.iframeVideo();
        simpleartigo.ui.galleryPostFormat();
      },

      lightBox: function () {

        var gallery = $('[data-lightbox="gallery"]', ".artigo-theme-container");

        gallery.length > 0 && gallery.each(function () {
          var ele = $(this);
          ele.magnificPopup({
            delegate: 'a[data-lightbox="gallery-item"]',
            type: "image",
            closeOnContentClick: true,
            closeBtnInside: false,
            image: { verticalFit: true },
            gallery: { enabled: true }
          });
        });
      },

      iframeVideo: function () {
        var t = $(".artigo-iframe-video-wrap", ".artigo-theme-container");
        t.length > 0 && t.each(function () {
          $(this).fitVids();
        });
      },

      galleryPostFormat: function () {
        var t = $(".artigo-blog-item-slideshow-wrap", ".artigo-theme-container");
        t.length > 0 && t.each(function () {
          var ele = t.find(".artigo-blog-item-slideshow"),
            transition = ele.data("transition"),
            autoplay = ele.data("autoplay"),
            stoponhover = ele.data("stoponhover"),
            navigation = t.find(".artigo-blog-item-slideshow-nav");

          transition || (transition = "fadeUp"); // fade, backSlide, goDown, fadeUp
          autoplay = false == autoplay ? !1 : !0;
          stoponhover = false == stoponhover ? !1 : !0;

          ele.owlCarousel({
            pagination: false,
            singleItem: true,
            autoHeight: true,
            navigation: navigation,
            autoPlay: autoplay,
            stopOnHover: stoponhover,
            transitionStyle: transition
          });

          navigation.find(".next").on("click", function () {
            ele.trigger('owl.next');
          });

          navigation.find(".prev").on("click", function () {
            ele.trigger('owl.prev');
          });
        });
      },
    },

    simpleartigo.footer = {

      goToTop: function () {

        $("div#artigo-goto-top a").on("click", function (e) {
          e.preventDefault();

          $("body,html").stop(true).animate({ scrollTop: 0 }, 700);
        });
      }
    },

    simpleartigo.utils = {

    },

    simpleartigo.documentOnReady = {
      init: function () {
        simpleartigo.header.stickyHeader();
        simpleartigo.ui.init();
        simpleartigo.footer.goToTop();

        simpleartigo.header.responsiveMenu();
        simpleartigo.header.subMenu();

        simpleartigo.documentOnReady.windowscroll();
      },

      windowscroll: function () {
        $(window).on('scroll', function () {

          simpleartigo.header.stickyHeader();
        });
      }
    };

  simpleartigo.documentOnLoad = {
    init: function () {

      simpleartigo.header.stickyHeader();
    }
  };

  simpleartigo.documentOnResize = {
    init: function () {
      simpleartigo.ui.gMapResize();
    }
  };
  $(document).ready(simpleartigo.documentOnReady.init);
  $(window).on("load", simpleartigo.documentOnLoad.init);
  $(window).on("resize", simpleartigo.documentOnResize.init);
})(jQuery);